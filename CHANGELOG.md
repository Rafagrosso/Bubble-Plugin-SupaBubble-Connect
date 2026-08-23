# Changelog

## Revisão de correções — 2026-08-23

Nenhum `params.json`, ID de campo, ID de state ou nome de state foi alterado, para que a
sincronização com o Bubble Plugin Editor não invalide expressões já usadas nos apps.

### Corrigido — crítico

- **Assinatura errada em 10 das 12 element actions.** Estavam declaradas como
  `function(properties, context)` em vez de `function(instance, properties, context)`.
  Como o Bubble passa os argumentos por posição, `properties` recebia o objeto `instance`
  e `context` recebia as properties: `properties.table_name` era `undefined` e
  `context.keys` lançava `TypeError`. Ficavam totalmente inoperantes as ações
  `Sign-up with Email User`, `Login with Google`, `Sign-up with Google`, `Update User`
  e `Insert / Update / Delete Row` (nos dois elementos).
- **`Get Row` publicava states inexistentes.** `publishRows()` chamava
  `publishState("grouped_by_1_json" | "_2_json" | "_3_json")`, que não estão declarados
  em `params.json`. A execução era interrompida naquele ponto, então
  `distinct_values`, `distinct_count`, as somas, `result_media`, `result_maximo`,
  `result_minimo`, `error_message` e **`is_loading` nunca eram publicados** — o elemento
  ficava permanentemente em "carregando". As três chamadas foram removidas; os mesmos
  dados continuam disponíveis em `grouped_by_N`, `grouped_by_N_count` e
  `grouped_by_N_aggregate`.
- **Realtime parava de atualizar após o primeiro refresh.** A `channelKey` não incluía o
  `refresh_trigger`, então o canal existente era reaproveitado — mas o callback do canal
  era um closure com um `requestId` já obsoleto, e todo evento recebido caía no
  early-return. O canal agora chama sempre a consulta mais recente
  (`instance.data.getRowLatestFetch`).
- **URL de imagem padrão quebrada.** `initialize.js` do `Supabase Auth` publicava
  `profile_image_url = "https:/ jpg"`. Agora usa a mesma imagem padrão do `update.js`.

### Corrigido — importante

- **`user_logged_in` re-disparava sem login.** `onAuthStateChange` chamava a verificação
  de sessão a cada evento (inclusive `TOKEN_REFRESHED`, ~1×/hora) e o anti-duplicação era
  por tempo (1s). Agora os eventos só disparam quando o estado de auth realmente muda.
- **Segunda instância do `Supabase Auth` nunca atualizava.** O listener global era
  registrado uma vez, capturando apenas a primeira instância. Agora há um registro de
  instâncias e o listener notifica todas.
- **Verificações de sessão concorrentes eram descartadas.** O flag `sessionCheckRunning`
  fazia a segunda chamada retornar sem fazer nada, perdendo o evento. Agora ela fica
  pendente e roda em seguida.
- **Mudanças de propriedade eram ignoradas após o bootstrap.** `enable_redirect`,
  `redirect_logged_out` e `hide_bubble_loading_bar` ficavam congelados nos valores do
  primeiro `update()`. A configuração passou a ser relida a cada atualização.
- **Client não era recriado ao trocar de Project ID** (ex.: keys de dev x live).
- **`Get Row` exigia o elemento `Supabase Auth` na página.** Só procurava
  `window.APP.supabase`. Agora também usa `window.SUPABUBBLE_CONNECT.supabase` e, em
  último caso, cria o client a partir das keys do plugin.
- **Element actions de dados exigiam usuário logado.** Falhavam com
  "Usuário não está logado no Supabase" mesmo quando a policy de RLS permitia acesso
  anônimo. Agora usam o `access_token` da sessão quando existe e a `anon key` caso
  contrário.
- **Popup de erro das element actions não aparecia.** `show_error_popup` fazia um
  `throw` dentro de uma promise, que só virava rejeição silenciosa. Agora exibe o alerta
  e publica a mensagem em `error_message`.
- **Vírgulas e parênteses quebravam filtros `OR` e busca textual** no `Get Row`. Valores
  com caracteres reservados do PostgREST passaram a ser devidamente citados.
- **Ações client-side sem verificação de client.** `Login`, `Sign-up`, `Logout` e
  `Login with Google` usavam `window.APP.supabase` direto e estouravam `TypeError` se o
  elemento `Supabase Auth` não estivesse na página.

### Melhorado

- `Insert Row (SS)` aceita uma lista de objetos JSON para inserção em lote.
- `Get Many Row (SS)` não envia mais `Prefer: count=exact`. O header forçava um `COUNT`
  completo da tabela em toda consulta e o resultado era descartado (`count` sempre foi o
  número de linhas retornadas — comportamento preservado).
- As 4 ações server-side agora abortam a requisição após 20s, em vez de deixar o workflow
  do Bubble pendurado.
- OAuth do Google: URL de redirect validada e sem o fragmento `#access_token` da sessão
  anterior; erros passaram a ser tratados.
- `Sign-up` grava `name`, `full_name` e `display_name` no `user_metadata`, alinhando com
  o que o `Update User` grava e o elemento `Supabase Auth` lê.
- Removida a implementação client-side morta e divergente em `client.js` das 4 ações
  server-side (o Bubble só executa `server.js` quando `type = server_side`).
- README com documentação completa de keys, states, eventos, operadores, uso de RLS e das
  assinaturas de função esperadas pelo Bubble.
