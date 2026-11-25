import { useEffect } from "react";
import { useNavigate } from "react-router";
import type { Session } from "@supabase/supabase-js";
import { redirectTargetAfterGoogle } from "@/lib/auth/google-oauth";
import { supabaseClient } from "@/utility/supabaseClient";

/**
 * After Google returns to the site root, send the user to the in-app path they
 * were trying to open (`?to=` stashed before the provider redirect).
 * Subscribing emits INITIAL_SESSION after the PKCE exchange, so this does not
 * also call getSession() (that second call contends for the auth lock).
 */
export function OAuthNextRedirect() {
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;

    const go = (session: Session | null) => {
      if (!active) return;
      const here = `${window.location.pathname}${window.location.search}`;
      const next = redirectTargetAfterGoogle(session, here);
      if (!next) return;
      navigate(next, { replace: true });
    };

    const { data } = supabaseClient.auth.onAuthStateChange((event, session) => {
      if (event !== "SIGNED_IN" && event !== "INITIAL_SESSION") return;
      go(session);
    });

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [navigate]);

  return null;
}
