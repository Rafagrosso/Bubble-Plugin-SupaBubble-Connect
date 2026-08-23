function(properties, context) {
  var email = properties.email;
  var password = properties.password;
  var name = properties.name;
  var phone = properties.phone;
  var showErrorPopup = properties.show_error_popup === true;
  var keepUserLogged = properties.keep_user_logged === true;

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

  function handleRedirect() {
    if (properties.redirect_after_signup === true && properties.redirect_url) {
      window.location.href = properties.redirect_url;
    }
  }

  if (!email) return showError("Informe o e-mail.");
  if (!password) return showError("Informe a senha.");
  if (password.length < 6) return showError("A senha deve ter no mínimo 6 caracteres.");

  var metadata = {};

  if (name) metadata.name = name;
  if (phone) metadata.phone = phone;

  return initSupabaseIfNeeded()
    .then(function(supabase) {
      return supabase.auth.signUp({
        email: email,
        password: password,
        options: {
          data: metadata
        }
      });
    })
    .then(function(result) {
      if (result.error) {
        var msg = result.error.message || "";
        var lowerMsg = msg.toLowerCase();

        if (
          lowerMsg.includes("already") ||
          lowerMsg.includes("registered") ||
          lowerMsg.includes("exists")
        ) {
          return showError("Usuário já está cadastrado.");
        }

        return showError("Erro ao cadastrar usuário: " + msg);
      }

      if (
        result.data &&
        result.data.user &&
        Array.isArray(result.data.user.identities) &&
        result.data.user.identities.length === 0
      ) {
        return showError("Usuário já está cadastrado.");
      }

      if (keepUserLogged) {
        handleRedirect();
        return result.data;
      }

      return window.APP.supabase.auth.signOut().then(function(logoutResult) {
        if (logoutResult && logoutResult.error) {
          return showError("Usuário cadastrado, mas ocorreu erro ao sair da conta: " + logoutResult.error.message);
        }

        handleRedirect();
        return result.data;
      });
    })
    .catch(function(error) {
      return showError("Erro inesperado: " + error.message);
    });
}