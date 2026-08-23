function(properties, context) {

  var provider = properties.provider
    ? String(properties.provider).trim().toLowerCase()
    : "google";

  var redirectUrl = properties.redirect_url
    ? String(properties.redirect_url).trim()
    : "";

  var showErrorPopup = properties.show_error_popup === true;

  function showError(message) {
    console.error(message);

    if (showErrorPopup) {
      alert(message);
    }

    return null;
  }

  if (typeof window === "undefined") {
    console.error("Este action deve ser executado apenas no Client Side.");
    return;
  }

  function loadScript(src) {
    return new Promise(function(resolve, reject) {

      if (window.supabase) {
        resolve();
        return;
      }

      var existingScript = document.querySelector(
        'script[src="' + src + '"]'
      );

      if (existingScript) {
        existingScript.addEventListener("load", resolve);
        existingScript.addEventListener("error", reject);
        return;
      }

      var script = document.createElement("script");
      script.src = src;
      script.async = true;
      script.onload = resolve;
      script.onerror = reject;

      document.head.appendChild(script);
    });
  }

  function initSupabaseIfNeeded() {

    window.APP = window.APP || {};

    if (window.APP.supabase) {
      return Promise.resolve(window.APP.supabase);
    }

    var projectId =
      context.keys["Project ID"] ||
      context.keys.project_id;

    var anonKey =
      context.keys["Anon Public Key"] ||
      context.keys.anon_public_key;

    if (!projectId) {
      return Promise.reject(
        new Error("Project ID não configurado.")
      );
    }

    if (!anonKey) {
      return Promise.reject(
        new Error("Anon Public Key não configurada.")
      );
    }

    var supabaseUrl = "https://" + projectId + ".supabase.co";

    return loadScript("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2")
      .then(function() {

        if (!window.supabase) {
          throw new Error("Biblioteca Supabase não carregada.");
        }

        window.APP.supabase = window.supabase.createClient(
          supabaseUrl,
          anonKey
        );

        return window.APP.supabase;
      });
  }

  if (!provider) {
    return showError("Informe o provider OAuth.");
  }

  return initSupabaseIfNeeded()
    .then(function(supabase) {

      return supabase.auth.signInWithOAuth({
        provider: provider,
        options: {
          redirectTo: redirectUrl || window.location.href
        }
      });

    })
    .then(function(result) {

      if (result && result.error) {
        return showError(
          "Erro ao iniciar login OAuth: " + result.error.message
        );
      }

      return result;

    })
    .catch(function(error) {

      console.error(error);

      return showError("Erro ao iniciar autenticação OAuth.");

    });

}