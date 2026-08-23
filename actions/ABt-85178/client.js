function(properties, context) {
  var provider = properties.provider || "google";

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

        window.APP.supabase = window.supabase.createClient(supabaseUrl, anonKey);
        return window.APP.supabase;
      });
  }

  return initSupabaseIfNeeded()
    .then(function(supabase) {
      return supabase.auth.signInWithOAuth({
        provider: provider,
        options: {
          redirectTo: properties.redirect_url || window.location.href
        }
      });
    })
    .catch(function(error) {
      console.error("Erro no login OAuth:", error.message);
    });
}