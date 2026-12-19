import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
const user = "11111111-1111-4111-8111-111111111111",
  admin = "22222222-2222-4222-8222-222222222222",
  outsider = "33333333-3333-4333-8333-333333333333";
test(
  "real PostgreSQL schema, RLS, deadline validation, atomic writes, unique outbox and DST",
  { timeout: 60000 },
  async () => {
    const db = new PGlite();
    await db.exec(
      `create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(bucket_id text,name text);`,
    );
    // PGlite has built-in gen_random_uuid; no pgcrypto extension needed in harness.
    const migration = (
      await readFile(
        new URL("../supabase/migrations/001_schema.sql", import.meta.url),
        "utf8",
      )
    ).replace("create extension if not exists pgcrypto;", "");
    await db.exec(migration);
    const upgrade = await readFile(
      new URL(
        "../supabase/migrations/003_automatic_recap_email.sql",
        import.meta.url,
      ),
      "utf8",
    );
    await db.exec(upgrade);
    await db.exec(upgrade);
    await db.exec(
      await readFile(
        new URL(
          "../supabase/migrations/004_morning_schedule.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );

    for (const name of [
      "005_questionnaire_refresh.sql",
      "006_year_end_collection.sql",
      "007_weekly_prompts_and_rotation.sql",
      "008_mail_provider.sql",
    ])
      await db.exec(
        await readFile(
          new URL("../supabase/migrations/" + name, import.meta.url),
          "utf8",
        ),
      );
    assert.equal(
      (await db.query("select count(*)::int as n from weeks")).rows[0].n,
      52,
    );
    const dst = await db.query(
      "select extract(hour from closes_at at time zone 'UTC')::int as hour from weeks where id in (11,12,42,43) order by id",
    );
    assert.deepEqual(
      dst.rows.map((x) => x.hour),
      [19, 18, 18, 19],
    );
    await db.exec(
      `insert into auth.users values('${user}'),('${admin}'),('${outsider}');insert into profiles values('${user}','participant','Eugi'),('${admin}','admin','Admin');`,
    );
    await assert.rejects(
      db.exec(
        `insert into profiles values('${outsider}','participant','Other')`,
      ),
    );
    await db.exec(
      `update weeks set opens_at=now()-interval '1 day',closes_at=now()+interval '1 day' where id=1;insert into storage.objects values('weekly-photos','${user}/1/photo.jpg');`,
    );
    const answer = {
      mood: 8,
      place: "Roma",
      activities: "Passeggiata",
      best: "Cena",
      next: "Riposo",
      partners_count: 0,
      group: "Ciao PDB",
      weekly_question: "Una piccola cosa",
      special_message: "Un pensiero personale",
    };
    const save = () =>
      db.query("select save_submission($1,1,$2,$3,100)", [
        user,
        JSON.stringify(answer),
        `${user}/1/photo.jpg`,
      ]);
    await save();
    await save();
    for (const invalid of [
      { ...answer, partners_count: -1 },
      { ...answer, partners_count: 1.5 },
      { ...answer, group: "" },
    ])
      await assert.rejects(
        db.query("select save_submission($1,1,$2,$3,100)", [
          user,
          JSON.stringify(invalid),
          `${user}/1/photo.jpg`,
        ]),
      );
    assert.equal(
      (await db.query("select count(*)::int n from submissions")).rows[0].n,
      1,
    );
    await assert.rejects(
      db.query("select save_submission($1,1,$2,$3,100)", [
        user,
        JSON.stringify({ ...answer, mood: 99 }),
        `${user}/1/photo.jpg`,
      ]),
    );
    assert.equal(
      (await db.query("select value from answers where question_id='mood'"))
        .rows[0].value,
      8,
    );
    await assert.rejects(
      db.query("select save_submission($1,1,$2,$3,100)", [
        user,
        JSON.stringify(answer),
        `${admin}/1/photo.jpg`,
      ]),
    );
    async function role(id, r = "authenticated") {
      await db.exec(
        `reset role;set role ${r};select set_config('request.jwt.claim.sub','${id}',false);`,
      );
    }
    await role(user);
    assert.equal(
      (await db.query("select count(*)::int n from answers")).rows[0].n,
      9,
    );
    assert.equal(
      (await db.query("select count(*)::int n from execution_logs")).rows[0].n,
      0,
    );
    await assert.rejects(db.exec("update profiles set role='admin'"));
    await assert.rejects(save());
    await assert.rejects(db.exec("select sync_weeks()"));
    await assert.rejects(
      db.exec("insert into reports(week_id,body) values(1,'injected')"),
    );
    await role(outsider);
    assert.equal(
      (await db.query("select count(*)::int n from answers")).rows[0].n,
      0,
    );
    assert.equal(
      (await db.query("select count(*)::int n from weeks")).rows[0].n,
      0,
    );
    await role("", "anon");
    await assert.rejects(db.exec("select * from submissions"));
    await assert.rejects(db.exec("select claim_notification()"));
    await db.exec("reset role");
    await db.exec(
      "insert into execution_logs(level,event) values('error','test')",
    );
    await role(admin);
    assert.equal(
      (await db.query("select count(*)::int n from execution_logs")).rows[0].n,
      1,
    );
    assert.equal(
      (await db.query("select count(*)::int n from photos")).rows[0].n,
      1,
    );
    await db.exec("reset role");
    await db.exec(
      "update weeks set closes_at=now()-interval '1 second' where id=1",
    );
    await assert.rejects(save());
    await db.exec(
      `insert into notifications(user_id,week_id,kind,key,payload) values('${user}',1,'invite','week-1-invite','{}') on conflict(key) do nothing;insert into notifications(user_id,week_id,kind,key,payload) values('${user}',1,'invite','week-1-invite','{}') on conflict(key) do nothing;`,
    );
    assert.equal(
      (await db.query("select count(*)::int n from notifications")).rows[0].n,
      1,
    );
    assert.equal(
      (await db.query("select * from claim_notification()")).rows.length,
      1,
    );
    assert.equal(
      (await db.query("select * from claim_notification()")).rows.length,
      0,
    );
    await db.exec(`delete from auth.users where id='${user}'`);
    assert.equal(
      (await db.query("select count(*)::int n from answers")).rows[0].n,
      0,
    );
    assert.equal(
      (await db.query("select count(*)::int n from photos")).rows[0].n,
      0,
    );
    await db.close();
  },
);
