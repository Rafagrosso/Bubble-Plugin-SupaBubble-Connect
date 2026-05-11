function(instance, properties, context) {

  if (instance.data.started) return;
  instance.data.started = true;

  window.APP = window.APP || {};

  window.__SUPABASE_AUTH_PLUGIN__ =
    window.__SUPABASE_AUTH_PLUGIN__ || {};

  const PROJECT_ID =
    context.keys["Project ID"] ||
    context.keys["Project ID - dev."];

  const ANON_KEY =
    context.keys["Anon Public Key"] ||
    context.keys["Anon Public Key - dev."];

  const ENABLE_REDIRECT = properties.enable_redirect === true;
  const REDIRECT_LOGGED_OUT = properties.redirect_logged_out || "";

  function publishScriptStatus(loaded, status) {
    instance.publishState("script_loaded", loaded);
    instance.publishState("script_status", status);
  }

  function publishLoggedOut() {
    instance.publishState("is_logged_in", false);
    instance.publishState("auth_status", "logged_out");
    instance.publishState("access_token", "");
    instance.publishState("refresh_token", "");
    instance.publishState("user_id", "");
    instance.publishState("email", "");
    instance.publishState("telefone", "");
    instance.publishState("nome", "Sem Nome");
    instance.publishState("profile_image_url", "");
  }

  function redirectLoggedOut() {
    if (!ENABLE_REDIRECT || !REDIRECT_LOGGED_OUT) return;

    var targetUrl = REDIRECT_LOGGED_OUT;

    if (window.location.href !== targetUrl && window.location.pathname !== targetUrl) {
      window.location.replace(targetUrl);
    }
  }

  function cleanOAuthUrl() {
    if (window.location.hash && window.location.hash.includes("access_token")) {
      window.history.replaceState(
        {},
        document.title,
        window.location.pathname + window.location.search
      );
    }
  }

  async function atualizarSessao() {
    if (!window.APP.supabase) {
      instance.publishState("auth_status", "error");
      publishLoggedOut();
      return;
    }

    instance.publishState("auth_status", "checking");

    try {
      const response = await window.APP.supabase.auth.getSession();
      const session = response && response.data ? response.data.session : null;

      if (!session || !session.user) {
        publishLoggedOut();
        redirectLoggedOut();
        return;
      }

      cleanOAuthUrl();

      const user = session.user;
      const metadata = user.user_metadata || {};

      const nome =
        metadata.display_name ||
        metadata.name ||
        metadata.full_name ||
        "Sem Nome";

      const telefone =
        metadata.phone ||
        metadata.phone_number ||
        metadata.telefone ||
        metadata.mobile ||
        "";

      const profileImageUrl =
        metadata.avatar_url ||
        metadata.picture ||
        metadata.profile_image_url ||
        metadata.photo_url ||
        metadata.image ||
        "";

      instance.publishState("is_logged_in", true);
      instance.publishState("auth_status", "logged_in");
      instance.publishState("access_token", session.access_token || "");
      instance.publishState("refresh_token", session.refresh_token || "");
      instance.publishState("user_id", user.id || "");
      instance.publishState("email", user.email || "");
      instance.publishState("telefone", telefone);
      instance.publishState("nome", nome);
      instance.publishState("profile_image_url", profileImageUrl);

    } catch(e) {
      instance.publishState("auth_status", "error");
      publishLoggedOut();
    }
  }

  function iniciarSupabase() {
    if (!PROJECT_ID || !ANON_KEY) {
      publishScriptStatus(false, "missing_keys");
      instance.publishState("auth_status", "error");
      publishLoggedOut();
      return;
    }

    if (!window.supabase) {
      publishScriptStatus(false, "error");
      instance.publishState("auth_status", "error");
      publishLoggedOut();
      return;
    }

    publishScriptStatus(true, "loaded");

    window.APP.supabase = window.APP.supabase || window.supabase.createClient(
      "https://" + PROJECT_ID + ".supabase.co",
      ANON_KEY,
      {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true
        }
      }
    );

    atualizarSessao();

    if (!window.APP.supabaseAuthListenerStarted) {
      window.APP.supabaseAuthListenerStarted = true;

      window.APP.supabase.auth.onAuthStateChange(function() {
        atualizarSessao();
      });
    }
  }

  if (window.supabase) {
    publishScriptStatus(true, "loaded");
    iniciarSupabase();
    return;
  }

  publishScriptStatus(false, "loading");

  if (window.APP.supabaseScriptLoading) {
    window.APP.supabaseScriptCallbacks = window.APP.supabaseScriptCallbacks || [];
    window.APP.supabaseScriptCallbacks.push(iniciarSupabase);
    return;
  }

  window.APP.supabaseScriptLoading = true;
  window.APP.supabaseScriptCallbacks = [iniciarSupabase];

  var script = document.createElement("script");
  script.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";
  script.async = true;

  script.onload = function() {
    window.APP.supabaseScriptLoading = false;
    publishScriptStatus(true, "loaded");

    var callbacks = window.APP.supabaseScriptCallbacks || [];
    window.APP.supabaseScriptCallbacks = [];

    callbacks.forEach(function(callback) {
      callback();
    });
  };

  script.onerror = function() {
    window.APP.supabaseScriptLoading = false;
    window.APP.supabaseScriptCallbacks = [];

    publishScriptStatus(false, "error");
    instance.publishState("auth_status", "error");
    publishLoggedOut();
  };

  document.head.appendChild(script);
}