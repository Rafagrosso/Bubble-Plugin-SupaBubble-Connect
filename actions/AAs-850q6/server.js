function(properties, context) {
  var email = properties.email;
  var password = properties.password;
  var name = properties.name;
  var phone = properties.phone;

  function returnSuccess(status, message, data) {
    return {
      success: true,
      error: false,
      status: String(status),
      message: message,
      data: data ? JSON.stringify(data) : ""
    };
  }

  function returnError(status, message, data) {
    return {
      success: false,
      error: true,
      status: String(status),
      message: message,
      data: data ? JSON.stringify(data) : ""
    };
  }

  var projectId =
    context.keys["Project ID"] ||
    context.keys.project_id;

  var anonKey =
    context.keys["Anon Public Key"] ||
    context.keys.anon_public_key;

  if (!email) {
    return returnError(400, "Informe o e-mail.");
  }

  if (!password) {
    return returnError(400, "Informe a senha.");
  }

  if (!/^(?=.*\d).{5,}$/.test(password)) {
    return returnError(
      400,
      "A senha deve conter no mínimo 5 caracteres e pelo menos 1 número."
    );
  }

  if (!projectId) {
    return returnError(500, "Project ID não configurado.");
  }

  if (!anonKey) {
    return returnError(500, "Anon Public Key não configurada.");
  }

  var metadata = {};

  if (name) metadata.name = name;
  if (phone) metadata.phone = phone;

  var url = "https://" + projectId + ".supabase.co/auth/v1/signup";

  return context.v3.request({
    method: "POST",
    uri: url,
    headers: {
      "apikey": anonKey,
      "Authorization": "Bearer " + anonKey,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      email: email,
      password: password,
      data: metadata
    })
  }).then(function(response) {
    var body = response.body;

    try {
      if (typeof body === "string") {
        body = JSON.parse(body);
      }
    } catch (e) {
      return returnError(
        response.statusCode || 500,
        "Erro ao interpretar resposta do Supabase.",
        {
          raw_response: response.body || null
        }
      );
    }

    if (response.statusCode >= 400) {
      var msg =
        body.msg ||
        body.message ||
        body.error_description ||
        body.error ||
        "Erro ao cadastrar usuário.";

      var lowerMsg = String(msg).toLowerCase();

      if (
        lowerMsg.indexOf("already") !== -1 ||
        lowerMsg.indexOf("registered") !== -1 ||
        lowerMsg.indexOf("exists") !== -1
      ) {
        return returnError(409, "Usuário já está cadastrado.");
      }

      return returnError(response.statusCode, msg, body);
    }

    if (
      body &&
      body.user &&
      Array.isArray(body.user.identities) &&
      body.user.identities.length === 0
    ) {
      return returnError(409, "Usuário já está cadastrado.");
    }

    return returnSuccess(201, "Usuário cadastrado com sucesso.", {
      user_id: body.user ? body.user.id : null,
      email: body.user ? body.user.email : email
    });
  }).catch(function(error) {
    return returnError(500, "Erro inesperado: " + error.message);
  });
}