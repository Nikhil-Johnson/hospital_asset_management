type Env = {
  supabaseUrl: string;
  supabaseKey: string;
  demoLoginEnabled: boolean;
};

function required(name: "VITE_SUPABASE_URL" | "VITE_SUPABASE_PUBLISHABLE_KEY"): string {
  const value = import.meta.env[name];
  if (!value || value.trim().length === 0) {
    throw new Error(
      `Missing ${name}. Copy .env.example to .env and fill in the Supabase project URL and publishable key.`,
    );
  }
  return value.trim();
}

export const env: Env = {
  supabaseUrl: required("VITE_SUPABASE_URL"),
  supabaseKey: required("VITE_SUPABASE_PUBLISHABLE_KEY"),
  // Phase-1 default: visible unless explicitly disabled.
  demoLoginEnabled: import.meta.env.VITE_ENABLE_DEMO_LOGIN !== "false",
};
