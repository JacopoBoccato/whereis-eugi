# Presentazione del 23 dicembre

Link dedicato: https://jacopoboccato.github.io/whereis-eugi/?demo=1&present=1

Questa anteprima usa una settimana di esempio già aperta, senza modificare il
calendario di produzione di gennaio. Non richiede login e non contatta il backend:
risposte e foto di esempio restano nel browser di chi la usa. Non invia email e non
accede alla rubrica privata. Il badge ANTEPRIMA rende esplicita questa distinzione.

## Percorso per mostrare l'idea

1. Apri il link e premi **Ricomincia** per partire con un questionario vuoto.
2. Mostra le domande fisse, la domanda della settimana e il messaggio speciale.
3. Compila i campi e aggiungi una foto di esempio.
4. Premi **Salva la settimana**: compare lo stato completato e la foto rimane visibile.
5. Ricarica per mostrare che il browser conserva le risposte e la foto.
6. Non sono presenti link o anticipazioni della sorpresa finale nell’interfaccia partecipante.
7. Premi **Ricomincia** per ripetere la presentazione: azzera solo i campioni di questa
   anteprima, lasciando intatti sessione privata e demo con strumenti amministratore.

Gli ID dei nove posti rimangono segnaposto finché la rubrica non sarà completa. Non
vengono inventati nomi o inviate email ai contatti già raccolti. La versione demo
con strumenti di simulazione resta disponibile con `?demo=1` senza `present=1`.

## Prima dell'avvio reale

L'invio della mail di accesso Gmail è stato verificato, ma l'accesso autenticato,
il salvataggio in Supabase e l'upload nello Storage devono ancora essere confermati
nel browser dopo la correzione JWT. L'anteprima non costituisce una verifica di quei
passaggi. Restano da completare gli account definitivi, la rubrica di nove amici,
Cron, il test degli invii Edge e la loro attivazione. Le prime email possono partire
a gennaio senza anticipare il calendario per la presentazione.
