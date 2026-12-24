// Where signed-in players' saves are stored. Fill in both values to turn on sign-in
// (see "Sign in and sync" in README.md). The "anon" / "publishable" key is meant to be
// public; the database rules in supabase/schema.sql protect each player's save.
// Never put the "service_role" or "secret" key here.
export const CLOUD = {
  url: '', // https://your-project.supabase.co
  key: '',
};
