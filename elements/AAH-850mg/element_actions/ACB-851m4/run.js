function(properties, context) {

  if (!window.APP || !window.APP.supabase) {
    return;
  }

  return window.APP.supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo:
        properties.redirect_url ||
        window.location.href
    }
  });

}