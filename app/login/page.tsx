"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Wordmark } from "@/app/components/Wordmark";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    setLoading(false);
    if (error) {
      setError("Email o password non corretti.");
      return;
    }
    router.push("/");
    router.refresh();
  }

  return (
    <main className="center">
      <div style={{ width: "100%", maxWidth: 380 }}>
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 20 }}>
          <Wordmark section="PLATFORM" />
        </div>
        <form className="card" onSubmit={onSubmit}>
          <h2>Accedi</h2>
          <label className="fld">
            <div className="lab">Email</div>
            <input
              type="email"
              value={email}
              autoComplete="username"
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </label>
          <label className="fld">
            <div className="lab">Password</div>
            <input
              type="password"
              value={password}
              autoComplete="current-password"
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </label>
          <button className="btn" type="submit" disabled={loading}>
            {loading ? "Accesso…" : "Entra"}
          </button>
          {error && (
            <div className="err" style={{ marginTop: 8 }}>
              {error}
            </div>
          )}
        </form>
        <p
          className="muted"
          style={{ textAlign: "center", fontSize: 12 }}
        >
          Chiedi al tuo allenatore email e password.
        </p>
      </div>
    </main>
  );
}
