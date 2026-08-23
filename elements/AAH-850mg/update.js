function(instance, properties, context) {

  const NS = window.SUPABUBBLE_CONNECT = window.SUPABUBBLE_CONNECT || {};
  window.APP = window.APP || {};

  const PROJECT_ID =
    context.keys["Project ID"] ||
    context.keys["Project ID - dev."];

  const ANON_KEY =
    context.keys["Anon Public Key"] ||
    context.keys["Anon Public Key - dev."];

  const DEFAULT_PROFILE_IMAGE_URL =
    "https://9a110ffb3215b92bf952624b5c975e2f.cdn.bubble.io/f1778532769206x387457561949613000/219eaea67aafa864db091919ce3f5d82.jpg";

  // As configurações são relidas em todo update, para que mudanças de
  // propriedade passem a valer mesmo depois do client já ter sido criado.
  instance.data.config = {
    enableRedirect: properties.enable_redirect === true,
    redirectLoggedOut: properties.redirect_logged_out || "",
    hideBubbleLoadingBar: properties.hide_bubble_loading_bar === true
  };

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

    if (NS.loadingBarTimer) {
      clearTimeout(NS.loadingBarTimer);
      NS.loadingBarTimer = null;
    }
  }

  function hideBubbleLoadingBarForPluginEvent() {
    if (!instance.data.config.hideBubbleLoadingBar) return;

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

    if (NS.loadingBarTimer) {
      clearTimeout(NS.loadingBarTimer);
    }

    NS.loadingBarTimer = setTimeout(function() {
      showBubbleLoadingBar();
    }, 2500);
  }

  function triggerPluginEvent(eventName) {
    try {
      if (typeof instance.triggerEvent !== "function") return;

      hideBubbleLoadingBarForPluginEvent();
      instance.triggerEvent(eventName);
    } catch(e) {}
  }

  // Só dispara os eventos quando o estado de autenticação realmente muda.
  // Sem isso, cada refresh de token do Supabase re-disparava user_logged_in.
  function triggerAuthEventsOnChange(primaryEventName, signature) {
    if (instance.data.authSignature === signature) return;

    instance.data.authSignature = signature;

    triggerPluginEvent(primaryEventName);
    triggerPluginEvent("auth_ready");
  }

  function syncLegacyNamespace() {
    if (NS.supabase) {
      window.APP.supabase = NS.supabase;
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
    var config = instance.data.config;

    if (!config.enableRedirect || !config.redirectLoggedOut) return;

    try {
      var target = new URL(config.redirectLoggedOut, window.location.origin);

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
    // Chamadas concorrentes não são descartadas: a última fica pendente e
    // roda logo depois, para não perder um evento de auth.
    if (instance.data.sessionCheckRunning) {
      instance.data.sessionCheckPending = true;
      return;
    }

    instance.data.sessionCheckRunning = true;

    syncLegacyNamespace();

    if (!NS.supabase) {
      instance.publishState("auth_status", "error");
      publishError("supabase_client_not_ready");
      publishLoggedOut();

      triggerAuthEventsOnChange("auth_error", "error|supabase_client_not_ready");

      instance.data.sessionCheckRunning = false;
      return;
    }

    instance.publishState("auth_status", "checking");

    try {
      const response = await NS.supabase.auth.getSession();
      const session = response && response.data ? response.data.session : null;

      if (!session || !session.user) {
        publishError("");
        publishLoggedOut();

        triggerAuthEventsOnChange("user_logged_out", "logged_out");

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

      triggerAuthEventsOnChange("user_logged_in", "logged_in|" + (user.id || ""));

    } catch(e) {
      var errorMessage = e && e.message ? e.message : "session_check_failed";

      instance.publishState("auth_status", "error");
      publishError(errorMessage);
      publishLoggedOut();

      triggerAuthEventsOnChange("auth_error", "error|" + errorMessage);

    } finally {
      instance.data.sessionCheckRunning = false;

      if (instance.data.sessionCheckPending) {
        instance.data.sessionCheckPending = false;
        atualizarSessao();
      }
    }
  }

  // Mantém sempre a versão mais recente do closure acessível ao listener
  // global, que é compartilhado por todas as instâncias do elemento.
  instance.data.refreshSession = atualizarSessao;

  NS.instances = NS.instances || [];

  if (!instance.data.registered) {
    instance.data.registered = true;
    NS.instances.push(instance);
  }

  function notifyAllInstances() {
    (NS.instances || []).forEach(function(registered) {
      try {
        if (registered.data && typeof registered.data.refreshSession === "function") {
          registered.data.refreshSession();
        }
      } catch(e) {}
    });
  }

  function iniciarSupabase() {
    if (!PROJECT_ID || !ANON_KEY) {
      publishScriptStatus(false, "missing_keys");
      instance.publishState("auth_status", "error");
      publishError("missing_project_id_or_anon_key");
      publishLoggedOut();

      triggerAuthEventsOnChange("auth_error", "error|missing_project_id_or_anon_key");

      return;
    }

    if (!window.supabase) {
      publishScriptStatus(false, "error");
      instance.publishState("auth_status", "error");
      publishError("supabase_script_not_available");
      publishLoggedOut();

      triggerAuthEventsOnChange("auth_error", "error|supabase_script_not_available");

      return;
    }

    publishScriptStatus(true, "loaded");

    // Recria o client se o Project ID mudou (ex.: keys de dev x live).
    if (!NS.supabase || NS.supabaseProjectId !== PROJECT_ID) {
      if (NS.supabaseAuthSubscription) {
        try {
          NS.supabaseAuthSubscription.unsubscribe();
        } catch(e) {}
        NS.supabaseAuthSubscription = null;
      }

      NS.supabase = window.supabase.createClient(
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

      NS.supabaseProjectId = PROJECT_ID;
      NS.supabaseAuthListenerStarted = false;
    }

    syncLegacyNamespace();

    if (!instance.data.supabaseReadyTriggered) {
      instance.data.supabaseReadyTriggered = true;
      triggerPluginEvent("supabase_ready");
    }

    atualizarSessao();

    if (!NS.supabaseAuthListenerStarted) {
      NS.supabaseAuthListenerStarted = true;

      const authListener = NS.supabase.auth.onAuthStateChange(function() {
        syncLegacyNamespace();
        notifyAllInstances();
      });

      if (authListener && authListener.data && authListener.data.subscription) {
        NS.supabaseAuthSubscription = authListener.data.subscription;
      }
    }
  }

  // Bootstrap do client acontece uma vez por instância / Project ID.
  if (instance.data.started && instance.data.startedProjectId === PROJECT_ID) {
    atualizarSessao();
    return;
  }

  if (PROJECT_ID && ANON_KEY) {
    instance.data.started = true;
    instance.data.startedProjectId = PROJECT_ID;
  }

  if (window.supabase) {
    publishScriptStatus(true, "loaded");
    iniciarSupabase();
    return;
  }

  publishScriptStatus(false, "loading");

  if (NS.supabaseScriptLoading) {
    NS.supabaseScriptCallbacks = NS.supabaseScriptCallbacks || [];
    NS.supabaseScriptCallbacks.push(iniciarSupabase);
    return;
  }

  NS.supabaseScriptLoading = true;
  NS.supabaseScriptCallbacks = [iniciarSupabase];

  var script = document.createElement("script");
  script.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";
  script.async = true;

  script.onload = function() {
    NS.supabaseScriptLoading = false;
    publishScriptStatus(true, "loaded");

    var callbacks = NS.supabaseScriptCallbacks || [];
    NS.supabaseScriptCallbacks = [];

    callbacks.forEach(function(callback) {
      try {
        callback();
      } catch(e) {}
    });
  };

  script.onerror = function() {
    NS.supabaseScriptLoading = false;
    NS.supabaseScriptCallbacks = [];

    publishScriptStatus(false, "error");
    instance.publishState("auth_status", "error");
    publishError("supabase_script_failed");
    publishLoggedOut();

    triggerAuthEventsOnChange("auth_error", "error|supabase_script_failed");
  };

  document.head.appendChild(script);
}
