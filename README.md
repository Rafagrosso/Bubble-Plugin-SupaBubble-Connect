# SupaBubble Connect

Plugin [Bubble](https://bubble.io) para conectar seu app ao [Supabase](https://supabase.com):
autenticação (e-mail/senha e Google), leitura de dados com filtros/agregações/realtime e
escrita de dados no cliente ou no servidor.

Este repositório é sincronizado com o Bubble Plugin Editor. O código-fonte vive nos
servidores do Bubble; o GitHub serve como controle de versão, forks e pull requests.
Depois de alterar arquivos aqui, use **Sincronizar** no Plugin Editor para trazer as
mudanças de volta para o plugin.

## Instalação e configuração

1. Adicione o plugin ao seu app Bubble.
2. Em **Plugins → SupaBubble Connect**, preencha as keys:
   - **Project ID** — apenas o ID do projeto, sem `https://` e sem `.supabase.co`.
     Ex.: para `https://abcdefghijklm.supabase.co`, informe `abcdefghijklm`.
   - **Anon Public Key** — a chave `anon` / `publishable` do projeto.
3. Coloque o elemento **Supabase Auth** na página (ou no reusable de cabeçalho).
   Ele cria o client compartilhado e mantém o estado de sessão.
4. Use as ações do plugin nos workflows.

> As duas keys são `client_safe`: elas ficam visíveis no navegador. Isso é esperado para a
> chave `anon` do Supabase — **a proteção real dos seus dados é o Row Level Security (RLS)**.
> Ative RLS em todas as tabelas e escreva policies antes de ir para produção.

## Elementos

### `Supabase Auth`

Elemento invisível que carrega o `supabase-js`, cria o client e publica o estado da sessão.
Deve existir **uma vez por página** (várias instâncias funcionam, mas são redundantes).

**States**

| State | Tipo | Descrição |
|---|---|---|
| `is_logged_in` | boolean | Há sessão ativa |
| `auth_status` | text | `idle`, `checking`, `logged_in`, `logged_out`, `error` |
| `access_token` | text | JWT do usuário — use nas ações server-side com RLS |
| `user_id` | text | UUID do usuário |
| `email` | text | E-mail do usuário |
| `nome` | text | `display_name` → `name` → `full_name` → `"Sem Nome"` |
| `telefone` | text | `phone` → `phone_number` → `telefone` → `mobile` |
| `profile_image_url` | text | `avatar_url` → `picture` → … → imagem padrão |
| `provider` | text | Provedor usado (`email`, `google`, …) |
| `user_metadata` | text | `user_metadata` completo em JSON |
| `error_message` | text | Último erro de autenticação |
| `script_loaded` / `script_status` | boolean / text | Carregamento do `supabase-js` |

**Eventos**

| Evento | Quando dispara |
|---|---|
| `supabase_ready` | Client criado e pronto para uso |
| `auth_ready` | Sempre que o estado de auth é resolvido/alterado |
| `user_logged_in` | Quando o usuário passa a estar logado |
| `user_logged_out` | Quando o usuário passa a estar deslogado |
| `auth_error` | Falha ao criar o client ou ao ler a sessão |

Os eventos só disparam quando o estado **muda de verdade** — um refresh de token do
Supabase não re-dispara `user_logged_in`.

**Ações do elemento:** `Login with Email User`, `Sign-up with Email User`,
`Login with Google`, `Sign-up with Google`, `Logout User`, `Update User`,
`Insert Row`, `Update Row`, `Delete Row`.

### `Get Row - Supabase`

Elemento invisível que consulta uma tabela e publica o resultado em states.

- **Filtros:** 4 filtros fixos (coluna / operador / valor) combinados por `AND` ou `OR`,
  mais um campo **Filtro Avançado** que aceita um JSON no formato
  `[{"column":"idade","operator":"maior que","value":18}]`.
- **Operadores:** `igual`, `diferente`, `maior que`, `maior ou igual`, `menor que`,
  `menor ou igual`, `parecido` (`like`), `ilike`, `in`, `is`, `entre`, `após a data`,
  `antes da data`.
- **Busca textual:** procura o texto em várias colunas (`ilike`, separadas por vírgula).
- **Paginação:** `Pagina` + `Quantidade por pagina` (usa `range`); publica
  `total_count`, `total_pages`, `has_more`. Sem `page_size`, usa `limit`.
- **Agregações:** somas (aceitam expressões como `"preco" * "quantidade"`), média,
  máximo, mínimo, agrupamento por até 3 colunas e valores distintos.
- **Realtime:** quando marcado, assina `postgres_changes` na tabela e refaz a consulta
  a cada alteração. Exige a tabela publicada em **Database → Replication** no Supabase.
- **`refresh_trigger`:** mude o valor deste campo para forçar uma nova consulta.
- **`debug_info`:** JSON com os parâmetros efetivamente usados na consulta — o primeiro
  lugar para olhar quando um filtro não retorna o que você espera.

## Ações de workflow

### Client-side (rodam no navegador, usam a sessão do usuário)

| Ação | Observações |
|---|---|
| `Login - Supabase` | E-mail/senha, com opção de exigir e-mail confirmado |
| `Sign-up - Supabase` | Cria o usuário e **desloga em seguida**, para forçar o fluxo de confirmação de e-mail |
| `Login with Google - Supabase` | OAuth; configure a URL de callback no Supabase |
| `Sign-up with Google - Supabase` | Idêntico ao login (o Supabase cria o usuário no primeiro acesso) |
| `Logout - Supabase` | Encerra a sessão, com redirecionamento opcional |
| `Update User - Supabase` | Atualiza `user_metadata` (nome, telefone, imagem) |

### Server-side (rodam no servidor do Bubble)

`Insert Row`, `Update Row`, `Delete Row` e `Get Many Row` — todas sufixadas com `(SS)`.

Retornam sempre: `success`, `status`, `data` (JSON em texto), `error`, `error_type`
(e `count` no `Get Many Row`).

Cada uma aceita três campos opcionais que sobrescrevem a configuração do plugin:

- **`project_id_input`** — outro Project ID.
- **`api_key_input`** — a key enviada no header `apikey`. Vazio = `Anon Public Key`.
- **`access_token`** — o JWT enviado no `Authorization: Bearer`. Vazio = a própria key.

Para respeitar RLS em nome do usuário logado: deixe `api_key_input` vazio e passe o
state `access_token` do elemento **Supabase Auth**.

Para ignorar RLS (operações administrativas): passe a `service_role` key em
`api_key_input`. **Nunca** exponha essa chave em um campo que possa ser lido no cliente,
nem a coloque nas keys `client_safe` do plugin.

`error_type` classifica a falha: `plugin_input`, `json_syntax`, `json_format`,
`plugin_key`, `network_or_fetch`, `auth_error`, `rls_or_permission_error`,
`table_not_found`, `table_or_payload_error`, `invalid_operator`, `supabase_<código>`.

## Desenvolvimento

Os arquivos `.js` são funções anônimas avaliadas pelo Bubble — não são módulos e não têm
`import`/`export`. As assinaturas esperadas são:

| Arquivo | Assinatura |
|---|---|
| `actions/*/client.js`, `actions/*/server.js` | `function(properties, context)` |
| `elements/*/initialize.js`, `reset.js` | `function(instance, context)` |
| `elements/*/update.js` | `function(instance, properties, context)` |
| `elements/*/preview.js` | `function(instance, properties)` |
| `elements/*/element_actions/*/run.js` | `function(instance, properties, context)` |

Os argumentos são posicionais: uma element action escrita como
`function(properties, context)` recebe o `instance` em `properties` e falha em silêncio.

`instance.publishState(nome, valor)` só aceita states declarados em `params.json`;
publicar um state inexistente interrompe a execução da função.

Para checar a sintaxe de todos os arquivos localmente:

```bash
for f in $(find . -name '*.js' -not -path './.git/*'); do
  { echo -n "var __f = ("; cat "$f"; echo ");"; } > /tmp/_check.js
  node --check /tmp/_check.js || echo "FALHOU: $f"
done
```

## Licença

MIT — veja [LICENSE](LICENSE).
