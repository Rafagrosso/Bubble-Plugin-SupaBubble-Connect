function(instance, properties, context) {

  window.SUPABUBBLE_CONNECT = window.SUPABUBBLE_CONNECT || {};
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
  const HIDE_BUBBLE_LOADING_BAR = properties.hide_bubble_loading_bar === true;

  const DEFAULT_PROFILE_IMAGE_URL =
    "https://9a110ffb3215b92bf952624b5c975e2f.cdn.bubble.io/f1778532769206x387457561949613000/219eaea67aafa864db091919ce3f5d82.jpg";

  if (instance.data.started && instance.data.startedProjectId === PROJECT_ID) {
    return;
  }

  if (PROJECT_ID && ANON_KEY) {
    instance.data.started = true;
    instance.data.startedProjectId = PROJECT_ID;
  }

  function publishScriptStatus(loaded, status) {
    instance.publishState("script_loaded", loaded);
    instance.publishState("script_status", status);
  }

  function publishError(message) {
    instance.publishState("error_message", message || "");
  }

  function showBubbleLoadingBar() {
    var style = document.getElementById("supabubble-hide-bubble-loading-bar");

    if (style) {
      style.remove();
    }

    if (window.SUPABUBBLE_CONNECT.loadingBarTimer) {
      clearTimeout(window.SUPABUBBLE_CONNECT.loadingBarTimer);
      window.SUPABUBBLE_CONNECT.loadingBarTimer = null;
    }
  }

  function hideBubbleLoadingBarForPluginEvent() {
    if (!HIDE_BUBBLE_LOADING_BAR) return;

    var styleId = "supabubble-hide-bubble-loading-bar";
    var existingStyle = document.getElementById(styleId);

    if (!existingStyle) {
      var style = document.createElement("style");
      style.id = styleId;
      style.textContent = `
        #nprogress,
        #nprogress .bar,
        #nprogress .peg,
        #nprogress .spinner {
          display: none !important;
          visibility: hidden !important;
          opacity: 0 !important;
          pointer-events: none !important;
        }
      `;

      document.head.appendChild(style);
    }

    if (window.SUPABUBBLE_CONNECT.loadingBarTimer) {
      clearTimeout(window.SUPABUBBLE_CONNECT.loadingBarTimer);
    }

    window.SUPABUBBLE_CONNECT.loadingBarTimer = setTimeout(function() {
      showBubbleLoadingBar();
    }, 2500);
  }

  function triggerPluginEventOnce(eventName, signature) {
    try {
      if (typeof instance.triggerEvent !== "function") return;

      var now = Date.now();
      var dedupeKey = eventName + "|" + (signature || "");
      var eventHistory = instance.data.eventHistory || {};
      var lastAt = eventHistory[dedupeKey] || 0;

      if (now - lastAt < 1000) return;

      eventHistory[dedupeKey] = now;
      instance.data.eventHistory = eventHistory;

      hideBubbleLoadingBarForPluginEvent();

      instance.triggerEvent(eventName);
    } catch(e) {}
  }

  function triggerAuthEvents(primaryEventName, signature) {
    triggerPluginEventOnce(primaryEventName, signature);
    triggerPluginEventOnce("auth_ready", signature);
  }

  function syncLegacyNamespace() {
    if (window.SUPABUBBLE_CONNECT.supabase) {
      window.APP.supabase = window.SUPABUBBLE_CONNECT.supabase;
    }
  }

  function publishLoggedOut() {
    instance.publishState("is_logged_in", false);
    instance.publishState("auth_status", "logged_out");
    instance.publishState("access_token", "");
    instance.publishState("user_id", "");
    instance.publishState("email", "");
    instance.publishState("telefone", "");
    instance.publishState("nome", "Sem Nome");
    instance.publishState("profile_image_url", DEFAULT_PROFILE_IMAGE_URL);
    instance.publishState("user_metadata", "{}");
    instance.publishState("provider", "");
  }

  function redirectLoggedOut() {
    if (!ENABLE_REDIRECT || !REDIRECT_LOGGED_OUT) return;

    try {
      var target = new URL(REDIRECT_LOGGED_OUT, window.location.origin);

      if (window.location.href !== target.href) {
        window.location.replace(target.href);
      }
    } catch(e) {
      publishError("invalid_redirect_url");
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
    if (instance.data.sessionCheckRunning) return;
    instance.data.sessionCheckRunning = true;

    syncLegacyNamespace();

    if (!window.SUPABUBBLE_CONNECT.supabase) {
      instance.publishState("auth_status", "error");
      publishError("supabase_client_not_ready");
      publishLoggedOut();

      triggerAuthEvents("auth_error", "supabase_client_not_ready");

      instance.data.sessionCheckRunning = false;
      return;
    }

    instance.publishState("auth_status", "checking");

    try {
      const response = await window.SUPABUBBLE_CONNECT.supabase.auth.getSession();
      const session = response && response.data ? response.data.session : null;

      if (!session || !session.user) {
        publishError("");
        publishLoggedOut();

        triggerAuthEvents("user_logged_out", "logged_out");

        redirectLoggedOut();
        return;
      }

      cleanOAuthUrl();

      const user = session.user;
      const metadata = user.user_metadata || {};
      const appMetadata = user.app_metadata || {};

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
        DEFAULT_PROFILE_IMAGE_URL;

      const provider = appMetadata.provider || "";

      instance.publishState("is_logged_in", true);
      instance.publishState("auth_status", "logged_in");
      instance.publishState("access_token", session.access_token || "");
      instance.publishState("user_id", user.id || "");
      instance.publishState("email", user.email || "");
      instance.publishState("telefone", telefone);
      instance.publishState("nome", nome);
      instance.publishState("profile_image_url", profileImageUrl);
      instance.publishState("user_metadata", JSON.stringify(metadata));
      instance.publishState("provider", provider);
      publishError("");

      triggerAuthEvents("user_logged_in", "logged_in_" + (user.id || ""));

    } catch(e) {
      var errorMessage = e && e.message ? e.message : "session_check_failed";

      instance.publishState("auth_status", "error");
      publishError(errorMessage);
      publishLoggedOut();

      triggerAuthEvents("auth_error", errorMessage);

    } finally {
      instance.data.sessionCheckRunning = false;
    }
  }

  function iniciarSupabase() {
    if (!PROJECT_ID || !ANON_KEY) {
      publishScriptStatus(false, "missing_keys");
      instance.publishState("auth_status", "error");
      publishError("missing_project_id_or_anon_key");
      publishLoggedOut();

      triggerAuthEvents("auth_error", "missing_project_id_or_anon_key");

      return;
    }

    if (!window.supabase) {
      publishScriptStatus(false, "error");
      instance.publishState("auth_status", "error");
      publishError("supabase_script_not_available");
      publishLoggedOut();

      triggerAuthEvents("auth_error", "supabase_script_not_available");

      return;
    }

    publishScriptStatus(true, "loaded");

    window.SUPABUBBLE_CONNECT.supabase =
      window.SUPABUBBLE_CONNECT.supabase ||
      window.supabase.createClient(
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

    syncLegacyNamespace();

    triggerPluginEventOnce(
      "supabase_ready",
      "supabase_ready_" + PROJECT_ID
    );

    atualizarSessao();

    if (!window.SUPABUBBLE_CONNECT.supabaseAuthListenerStarted) {
      window.SUPABUBBLE_CONNECT.supabaseAuthListenerStarted = true;

      const authListener =
        window.SUPABUBBLE_CONNECT.supabase.auth.onAuthStateChange(function() {
          syncLegacyNamespace();
          atualizarSessao();
        });

      if (authListener && authListener.data && authListener.data.subscription) {
        window.SUPABUBBLE_CONNECT.supabaseAuthSubscription =
          authListener.data.subscription;
      }
    }
  }

  if (window.supabase) {
    publishScriptStatus(true, "loaded");
    iniciarSupabase();
    return;
  }

  publishScriptStatus(false, "loading");

  if (window.SUPABUBBLE_CONNECT.supabaseScriptLoading) {
    window.SUPABUBBLE_CONNECT.supabaseScriptCallbacks =
      window.SUPABUBBLE_CONNECT.supabaseScriptCallbacks || [];

    window.SUPABUBBLE_CONNECT.supabaseScriptCallbacks.push(iniciarSupabase);
    return;
  }

  window.SUPABUBBLE_CONNECT.supabaseScriptLoading = true;
  window.SUPABUBBLE_CONNECT.supabaseScriptCallbacks = [iniciarSupabase];

  var script = document.createElement("script");
  script.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";
  script.async = true;

  script.onload = function() {
    window.SUPABUBBLE_CONNECT.supabaseScriptLoading = false;
    publishScriptStatus(true, "loaded");

    var callbacks = window.SUPABUBBLE_CONNECT.supabaseScriptCallbacks || [];
    window.SUPABUBBLE_CONNECT.supabaseScriptCallbacks = [];

    callbacks.forEach(function(callback) {
      callback();
    });
  };

  script.onerror = function() {
    window.SUPABUBBLE_CONNECT.supabaseScriptLoading = false;
    window.SUPABUBBLE_CONNECT.supabaseScriptCallbacks = [];

    publishScriptStatus(false, "error");
    instance.publishState("auth_status", "error");
    publishError("supabase_script_failed");
    publishLoggedOut();

    triggerAuthEvents("auth_error", "supabase_script_failed");
  };

  document.head.appendChild(script);
}