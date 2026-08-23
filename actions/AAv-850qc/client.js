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
    window.SUPABUBBLE_CONNECT = window.SUPABUBBLE_CONNECT || {};
    window.APP = window.APP || {};

    if (window.SUPABUBBLE_CONNECT.supabase) {
      window.APP.supabase = window.SUPABUBBLE_CONNECT.supabase;
      return Promise.resolve(window.SUPABUBBLE_CONNECT.supabase);
    }

    if (window.APP.supabase) {
      window.SUPABUBBLE_CONNECT.supabase = window.APP.supabase;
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

        var client = window.supabase.createClient(supabaseUrl, anonKey);

        window.APP.supabase = client;
        window.SUPABUBBLE_CONNECT.supabase = client;

        return client;
      });
  }

  function normalizeUrl(url) {
    if (!url) return "";

    url = String(url).trim();

    if (url.indexOf("//") === 0) {
      return "https:" + url;
    }

    return url;
  }

  var name = properties.name;
  var phone = properties.phone;
  var profileImageUrl = normalizeUrl(properties.profile_image_url);

  var userData = {};

  if (name) {
    userData.name = name;
    userData.full_name = name;
    userData.display_name = name;
  }

  if (phone) {
    userData.phone = phone;
    userData.telefone = phone;
    userData.phone_number = phone;
  }

  if (profileImageUrl) {
    userData.picture = profileImageUrl;
    userData.avatar_url = profileImageUrl;
    userData.profile_image_url = profileImageUrl;
    userData.photo_url = profileImageUrl;
    userData.image = profileImageUrl;
  }

  if (Object.keys(userData).length === 0) {
    return showError("Nenhum dado informado para atualizar.");
  }

  return initSupabaseIfNeeded()
    .then(function(supabase) {
      return supabase.auth.getSession()
        .then(function(sessionResult) {
          if (
            sessionResult.error ||
            !sessionResult.data ||
            !sessionResult.data.session ||
            !sessionResult.data.session.user
          ) {
            return showError("Usuário não está logado.");
          }

          return supabase.auth.updateUser({
            data: userData
          });
        });
    })
    .then(function(result) {
      if (!result) return null;

      if (result.error) {
        return showError("Erro ao atualizar dados do usuário: " + result.error.message);
      }

      console.log("Dados do usuário atualizados com sucesso.");

      return result.data;
    })
    .catch(function(error) {
      return showError("Erro inesperado ao atualizar dados do usuário: " + error.message);
    });
}