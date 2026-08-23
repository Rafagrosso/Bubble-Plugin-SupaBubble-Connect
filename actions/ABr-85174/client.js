function(properties, context) {
  window.SUPABUBBLE_CONNECT = window.SUPABUBBLE_CONNECT || {};
  window.APP = window.APP || {};

  var supabase =
    window.SUPABUBBLE_CONNECT.supabase ||
    window.APP.supabase;

  if (!supabase || !supabase.auth) {
    alert("Supabase não foi inicializado.");
    return;
  }

  function currentUrlWithoutHash() {
    return window.location.origin + window.location.pathname + window.location.search;
  }

  var redirectTo = properties.redirect_url || currentUrlWithoutHash();

  try {
    redirectTo = new URL(redirectTo, window.location.origin).href;
  } catch(e) {
    alert("URL de redirecionamento inválida.");
    return;
  }

  return supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: redirectTo
    }
  }).then(function(result) {
    if (result && result.error) {
      console.error("[SupaBubble Connect] Erro no login com Google: " + result.error.message);
      alert("Erro ao entrar com o Google: " + result.error.message);
    }
  }).catch(function(error) {
    console.error("[SupaBubble Connect] Erro inesperado no login com Google.", error);
  });
}
