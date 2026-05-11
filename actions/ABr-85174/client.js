function(properties, context) {

  return window.APP.supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo:
        properties.redirect_url ||
        window.location.href
    }
  });

}