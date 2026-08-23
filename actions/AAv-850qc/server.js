function(properties, context) {
  var accessToken = properties.access_token;
  var name = properties.name;
  var phone = properties.phone;
  var profileImageUrl = properties.profile_image_url;

  var projectId =
    context.keys["Project ID"] ||
    context.keys.project_id;

  var anonKey =
    context.keys["Anon Public Key"] ||
    context.keys.anon_public_key;

  function response(success, error, status, message) {
    return {
      success: success,
      error: error || "",
      status: status || 0,
      message: message || ""
    };
  }

  function normalizeUrl(url) {
    if (!url) return "";

    url = String(url).trim();

    if (url.indexOf("//") === 0) {
      return "https:" + url;
    }

    return url;
  }

  if (!projectId) {
    return response(false, "Project ID não configurado.", 400, "Project ID não configurado.");
  }

  if (!anonKey) {
    return response(false, "Anon Public Key não configurada.", 400, "Anon Public Key não configurada.");
  }

  if (!accessToken) {
    return response(false, "Access token não informado.", 401, "Usuário não autenticado.");
  }

  var userData = {};

  profileImageUrl = normalizeUrl(profileImageUrl);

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
    return response(false, "Nenhum dado informado para atualizar.", 400, "Nenhum dado informado para atualizar.");
  }

  var url = "https://" + projectId + ".supabase.co/auth/v1/user";

  return fetch(url, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      "apikey": anonKey,
      "Authorization": "Bearer " + accessToken
    },
    body: JSON.stringify({
      data: userData
    })
  })
  .then(function(res) {
    return res.json().then(function(data) {
      if (!res.ok) {
        return response(
          false,
          data.msg || data.message || data.error || "Erro ao atualizar usuário.",
          res.status,
          "Erro ao atualizar dados do usuário."
        );
      }

      return response(
        true,
        "",
        res.status,
        "Dados do usuário atualizados com sucesso."
      );
    });
  })
  .catch(function(error) {
    return response(
      false,
      error.message || "Erro inesperado.",
      500,
      "Erro inesperado ao atualizar dados do usuário."
    );
  });
}