# Teste de Performance com k6 - E-commerce Performance Lab API

Projeto de testes de performance com [k6](https://k6.io) para a API de e-commerce local (`http://localhost:3000`, Swagger em `/api-docs`).

O projeto contém dois testes principais (modelo fechado e modelo aberto) e um teste extra para o bônus, que evidencia endpoints fora do SLO.

## SLO considerado

Valores esperados para todos os endpoints da API:

- Latência/duração média das requests de até **400ms**
- Até **1%** de erros (erros da aplicação, não erros causados por requisições inválidas do teste)

## Estrutura do projeto

```
.
├── fixtures/
│   └── products.json              # massa de dados (50 produtos)
├── helpers/
│   └── requests/
│       ├── postLogin.js           # POST /auth/login
│       ├── postRegister.js        # POST /auth/register
│       ├── getAuthenticatedUser.js # GET /auth/me
│       ├── postProducts.js        # POST /products
│       ├── getProducts.js         # GET  /products          (bônus)
│       ├── getSearchProducts.js   # GET  /search/products   (bônus)
│       └── getOrders.js           # GET  /orders            (bônus)
├── tests/
│   ├── modelo-fechado.js          # carga baseada em VUs
│   ├── modelo-aberto.js           # carga baseada em throughput
│   └── bonus.js                   # endpoints com lentidão e erros
├── docs/
│   ├── BONUS.md                   # explicação e evidências do bônus
│   └── img/                       # imagens utilizadas na documentação
├── reports/
│   ├── modelo-fechado.html        # relatório do modelo fechado
│   ├── modelo-aberto.html         # relatório do modelo aberto
│   └── bonus.html                 # relatório do bônus
└── README.md
```

## Como executar

Pré-requisitos: [k6 instalado](https://grafana.com/docs/k6/latest/set-up/install-k6/) e a API rodando em `localhost:3000`.

```bash
# Modelo fechado
k6 run tests/modelo-fechado.js

# Modelo aberto
k6 run tests/modelo-aberto.js

# Bônus (endpoints fora do SLO)
k6 run tests/bonus.js

# Gerar relatório HTML com o dashboard web do k6
K6_WEB_DASHBOARD=true K6_WEB_DASHBOARD_EXPORT=reports/modelo-fechado.html k6 run tests/modelo-fechado.js
K6_WEB_DASHBOARD=true K6_WEB_DASHBOARD_EXPORT=reports/modelo-aberto.html k6 run tests/modelo-aberto.js
K6_WEB_DASHBOARD=true K6_WEB_DASHBOARD_EXPORT=reports/bonus.html k6 run tests/bonus.js

# Apontando para outra URL
k6 run -e BASE_URL=http://localhost:3000 tests/modelo-fechado.js
```

## Relatórios das execuções

Os relatórios HTML das execuções realizadas estão disponíveis em [`reports/`](reports/):

- [`Modelo fechado`](reports/modelo-fechado.html)
- [`Modelo aberto`](reports/modelo-aberto.html)
- [`Bônus`](reports/bonus.html)

Para gerar novamente os relatórios, use as variáveis de ambiente do dashboard web do k6 mostradas na seção anterior.

## Onde cada conceito foi aplicado

### 1. Rampup e Rampdown (stages)

**Onde:** `tests/modelo-fechado.js` (`stages`) e `tests/modelo-aberto.js` (`stages` do cenário `ramping_arrival`).

No modelo fechado, o teste sobe até 10 VUs, mantém a carga e desce até 0 (perfil de *average load*):

```javascript
stages: [
  { duration: '30s', target: 10 },  // rampup
  { duration: '2m',  target: 10 },  // carga constante
  { duration: '30s', target: 0 },   // rampdown
],
```

No modelo aberto, a rampa é feita sobre a taxa de iterações por segundo:

```javascript
stages: [
  { target: 10, duration: '5s' },
  { target: 10, duration: '10s' },
  { target: 1,  duration: '5s' },
],
```

### 2. Think Time (sleep)

**Onde:** `tests/modelo-fechado.js`.

Após cada requisição há um `sleep(0.5)`, simulando o tempo que um usuário real leva entre uma ação e outra:

```javascript
let resRegister = registerUser(`User ${Date.now()}`, userEmail, "123456")
check(resRegister, { "register status is 201": (r) => r.status === 201 });
sleep(0.5);
```

No modelo aberto o `sleep` foi removido de propósito: nele quem controla a carga é a taxa de chegada (iterações por segundo), e não o comportamento do usuário virtual.

### 3. Checks

**Onde:** `tests/modelo-fechado.js`, `tests/modelo-aberto.js` e `tests/bonus.js`.

Cada requisição tem um check validando o status esperado, com nomes distintos para facilitar a leitura do relatório:

```javascript
check(resRegister,          { "register status is 201":           (r) => r.status === 201 });
check(resAuthenticatedUser, { "authenticated user status is 200": (r) => r.status === 200 });
check(resProducts,          { "create product status is 201":     (r) => r.status === 201 });
```

### 4. Thresholds

**Onde:** bloco `thresholds` dentro de `options`, em todos os testes.

Os thresholds refletem o SLO, tanto de forma global quanto por endpoint (usando as métricas customizadas):

```javascript
thresholds: {
  // SLO global
  http_req_duration: ['avg <= 400'],
  http_req_failed:   ['rate <= 0.01'],

  // SLO por endpoint
  post_register_duration:          ['avg <= 400'],
  post_register_failed:            ['rate <= 0.01'],
  get_authenticated_user_duration: ['avg <= 400'],
  get_authenticated_user_failed:   ['rate <= 0.01'],
  post_products_duration:          ['avg <= 400'],
  post_products_failed:            ['rate <= 0.01'],
}
```

### 5. Geração dinâmica de dados

**Onde:** função `default` de `tests/modelo-fechado.js` e `tests/modelo-aberto.js`.

O cadastro de usuário exige e-mail único. Ele é gerado combinando o id do VU, o número da iteração e o timestamp:

```javascript
const userEmail = `user_${exec.vu.idInTest}_${exec.vu.iterationInInstance}_${Date.now()}@qa.com`
let resRegister = registerUser(`User ${Date.now()}`, userEmail, "123456")
```

### 6. Reaproveitamento de dados de outra request

**Onde:** `setup()` e `default` dos testes.

O token obtido no login (feito uma única vez no `setup`) é reaproveitado nas requisições autenticadas:

```javascript
export function setup() {
  let resLogin = performLogin("admin@ecommerce.local", "123456")
  return resLogin.json('token')          // token retornado pelo setup
}

export default function (data) {         // data = token
  authenticatedUser(data)                // GET /auth/me
  createProduct(product, data)           // POST /products
}
```

### 7. Variáveis de ambiente

**Onde:** todos os arquivos em `helpers/requests/`.

A URL base é lida de `__ENV.BASE_URL`, com valor padrão para execução local:

```javascript
const baseUrl = __ENV.BASE_URL || 'http://localhost:3000';
```

Uso:

```bash
k6 run -e BASE_URL=http://outro-host:3000 tests/modelo-fechado.js
```

### 8. Data Driven Test com SharedArray

**Onde:** `tests/modelo-fechado.js` e `tests/modelo-aberto.js`, usando `fixtures/products.json`.

O arquivo externo é carregado uma única vez e compartilhado entre os VUs (economiza memória). A cada iteração, um produto é sorteado e enviado no cadastro:

```javascript
const products = new SharedArray('products', function () {
  return JSON.parse(open('../fixtures/products.json'));
});

// no default
const product = products[Math.floor(Math.random() * products.length)];
let resProducts = createProduct(product, data)
```

### 9. Função setup

**Onde:** `export function setup()` em todos os testes.

Executa uma única vez antes da carga: faz o login do admin e devolve o token, que é passado para a função `default` de todos os VUs (veja o item 6).

### 10. Métricas customizadas

**Onde:** topo de `tests/modelo-fechado.js`, `tests/modelo-aberto.js` e `tests/bonus.js`.

Para cada endpoint foram criadas quatro métricas, uma de cada tipo:

| Tipo    | Exemplo                            | O que mede                         |
| ------- | ---------------------------------- | ---------------------------------- |
| Trend   | `post_register_duration`           | tempo de resposta                  |
| Counter | `post_register_reqs`               | total de requisições               |
| Rate    | `post_register_failed`             | proporção de respostas com falha   |
| Gauge   | `post_register_last_body_length`   | tamanho do body da última resposta |

```javascript
const postRegisterDuration = new Trend('post_register_duration');
const postRegisterReqs = new Counter('post_register_reqs');
const postRegisterFailed = new Rate('post_register_failed');
const postRegisterLastBodyLength = new Gauge('post_register_last_body_length');

// no default
postRegisterDuration.add(resRegister.timings.duration);
postRegisterReqs.add(1);
postRegisterFailed.add(resRegister.status < 200 || resRegister.status >= 400);
postRegisterLastBodyLength.add(resRegister.body.length);
```

Os prefixos usados são `post_register_*`, `get_authenticated_user_*` e `post_products_*` (testes principais), além de `get_products_*`, `get_search_products_*` e `get_orders_*` (bônus).

### 11. Modelo fechado (baseado em VUs)

**Onde:** `tests/modelo-fechado.js`.

A carga é definida pela quantidade de usuários virtuais simultâneos (até 10 VUs, via `stages`). Cada VU só inicia a próxima iteração depois de terminar a anterior, e por isso o throughput varia conforme o tempo de resposta da API.

### 12. Modelo aberto (baseado em throughput)

**Onde:** `tests/modelo-aberto.js` (e `tests/bonus.js`).

A carga é definida pela taxa de chegada de iterações, independentemente do tempo de resposta da API. Foram usados dois executors:

- `constant-arrival-rate`: 10 iterações por segundo durante 20s.
- `ramping-arrival-rate`: sobe e desce a taxa de iterações por segundo (com `startTime: '25s'` para não sobrepor o primeiro cenário).

```javascript
scenarios: {
  const_arrival_rate: {
    executor: 'constant-arrival-rate',
    duration: '20s',
    rate: 10,
    timeUnit: '1s',
    preAllocatedVUs: 5,
    maxVUs: 20,
  },
  ramping_arrival: {
    executor: 'ramping-arrival-rate',
    startTime: '25s',
    startRate: 2,
    timeUnit: '1s',
    preAllocatedVUs: 5,
    maxVUs: 20,
    stages: [ /* ... */ ],
  },
},
```

### 13. Modularização

**Onde:** pasta `helpers/requests/`.

Cada requisição HTTP foi extraída para um módulo próprio, com uma função que recebe os dados necessários e retorna a resposta. Os testes apenas importam e chamam essas funções, sem repetir URL, headers ou body:

```javascript
import performLogin from '../helpers/requests/postLogin.js'
import registerUser from '../helpers/requests/postRegister.js'
import authenticatedUser from '../helpers/requests/getAuthenticatedUser.js'
import createProduct from '../helpers/requests/postProducts.js'
```

## Bônus: endpoints com lentidão e erros acima do SLO

O arquivo `tests/bonus.js` testa os endpoints identificados como fora do SLO, usando o modelo aberto (`ramping-arrival-rate`, de 5 até 40 iterações por segundo, cada iteração faz três requisições e pode gerar até cerca de 120 req/s).

| Endpoint               | Problema                 | Resultado medido                                 | SLO   |
| ---------------------- | ------------------------ | ------------------------------------------------ | ----- |
| `GET /products`        | Lentidão                 | média de ~772,91ms (p95: ~2,51s)                | 400ms |
| `GET /search/products` | Lentidão                 | média de ~1,19s (mediana: ~2,01s)                | 400ms |
| `GET /orders`          | Erros da aplicação (503) | ~27,04% das respostas, com a mensagem "Falha temporária ao processar a solicitação" | 1%    |

Observações:

- Com carga baixa (cerca de 15 req/s, no modelo fechado), os três endpoints respondiam dentro do SLO. Os problemas aparecem sob carga, o que mostra a vantagem do modelo aberto para esse tipo de investigação.
- Os thresholds do `bonus.js` seguem o SLO e **falham de propósito**: é essa falha que evidencia os endpoints problemáticos.
- Os erros do `GET /orders` são `503` (erro do servidor), ou seja, não foram causados por requisições inválidas do teste.
- A explicação completa, as condições da execução e todas as evidências estão em [`docs/BONUS.md`](docs/BONUS.md).
- O relatório HTML desta execução pode ser aberto em [`reports/bonus.html`](reports/bonus.html).