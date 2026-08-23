function(properties, context) {
  var email = properties.email;
  var password = properties.password;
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

        window.APP.supabase = window.supabase.createClient(supabaseUrl, anonKey);
        return window.APP.supabase;
      });
  }

  if (!email) return showError("Informe o e-mail.");
  if (!password) return showError("Informe a senha.");

  return initSupabaseIfNeeded()
    .then(function(supabase) {
      return supabase.auth.signInWithPassword({
        email: email,
        password: password
      });
    })
    .then(async function(result) {
      if (result.error) {
        return showError("E-mail ou senha inválidos.");
      }

      var user = result.data && result.data.user ? result.data.user : null;

      if (!user) {
        return showError("Não foi possível realizar o login.");
      }

      var exigirEmailConfirmado =
        properties.require_confirmed_email === true;

      var emailConfirmado =
        !!user.email_confirmed_at ||
        !!user.confirmed_at;

      if (exigirEmailConfirmado && !emailConfirmado) {
        await window.APP.supabase.auth.signOut();

        return showError("Confirme seu e-mail antes de acessar sua conta.");
      }

      if (
        properties.redirect_after_login === true &&
        properties.redirect_url
      ) {
        window.location.href = properties.redirect_url;
      }

      return result.data;
    })
    .catch(function(error) {
      return showError("Erro interno ao realizar login: " + error.message);
    });
}