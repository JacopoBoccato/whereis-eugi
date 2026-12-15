import { withWeeklyQuote } from "./quotes.js";
import { formatRecap } from "./format.js";
export { due, validateSettings } from "./schedule.js";
export function message(week, questions, answers) {
  return withWeeklyQuote(formatRecap(week, questions, answers), week);
}
