function(properties, context) {

  var showErrorPopup = properties.show_error_popup === true;

  function showError(message) {
    console.error(message);

    if (showErrorPopup) {
      alert(message);
    }

    return null;
  }

  function loadScript(src) {
    return new Promise(function(resolve, reject) {
      if (window.supabase) {
        resolve();
        return;
      }

      var existingScript = document.querySelector('script[src="' + src + '"]');

      if (existingScript) {
        existingScript.onload = resolve;
        existingScript.onerror = reject;
        return;
      }

      var script = document.createElement("script");
      script.src = src;
      script.onload = resolve;
      script.onerror = reject;
      document.head.appendChild(script);
    });
  }

  function initSupabaseIfNeeded() {
    if (!window.APP) {
      window.APP = {};
    }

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
      return Promise.reject(new Error("Project ID não configurado."));
    }

    if (!anonKey) {
      return Promise.reject(new Error("Anon Public Key não configurada."));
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

  return initSupabaseIfNeeded()
    .then(function(supabase) {

      return supabase.auth.signOut();

    })
    .then(function(result) {

      if (result && result.error) {
        return showError("Erro ao realizar logout: " + result.error.message);
      }

      if (
        properties.checkbox === true &&
        properties.input
      ) {
        window.location.href = properties.input;
      }

    })
    .catch(function(error) {
      return showError("Erro inesperado: " + error.message);
    });

}