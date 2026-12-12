# Bônus: endpoints com lentidão e erros acima do SLO

Este documento mostra os endpoints da API de e-commerce que violam o SLO durante um teste de carga, a requisição feita para cada um e as métricas que comprovam o problema.

**SLO (todos os endpoints):**

- Duração média das requests de até **400ms**
- Até **1%** de erros da aplicação

## 1. Resumo

| Endpoint | Problema | Resultado medido | SLO | Situação |
| --- | --- | --- | --- | --- |
| `GET /products` | Lentidão | média de **772,91ms** (p95: 2,51s) | 400ms | Violado |
| `GET /search/products` | Lentidão | média de **1,19s** (mediana: 2,01s) | 400ms | Violado |
| `GET /orders` | Erros da aplicação | **27,04%** de falhas (924 de 3417), respostas HTTP 503 | 1% | Violado |

Todos os valores deste documento vêm de uma única execução de `tests/bonus.js`, a mesma dos prints e do relatório `reports/bonus.html`.

![alt text](img/resumo-thresholds.png)

## 2. Como os problemas foram encontrados

1. Foi feito um teste de descoberta que chamava todos os endpoints do Swagger, com uma tag `name` por endpoint e thresholds do SLO por tag. Nessa execução, três endpoints apareceram com ✗: `GET /products` (média de 1,03s), `GET /search/products` (média de 1,21s) e `GET /orders` (23,48% de erro).
2. Ao isolar esses três endpoints no modelo fechado, com ~15 req/s, todos responderam dentro do SLO (cerca de 60ms e 0% de erro). Ou seja, os problemas dependem da carga.
3. O teste foi refeito no **modelo aberto** (`ramping-arrival-rate`), em que a taxa de requisições é fixa e não se reduz quando a API fica lenta. Com isso os três problemas foram reproduzidos. Essa é a execução usada como evidência neste documento.

## 3. Condições do teste

- Arquivo: `tests/bonus.js`
- Executor: `ramping-arrival-rate`, de 5 até 40 iterações por segundo (cada iteração faz 3 requisições, ou seja, até ~120 req/s)
- Estágios: 30s até 10 it/s, 1m até 20 it/s, 1m até 40 it/s, 30s até 0
- VUs: 50 pré-alocados, máximo de 200
- API: local, `http://localhost:3000`

```javascript
scenarios: {
  bonus_open_model: {
    executor: 'ramping-arrival-rate',
    startRate: 5,
    timeUnit: '1s',
    preAllocatedVUs: 50,
    maxVUs: 200,
    stages: [
      { target: 10, duration: '30s' },
      { target: 20, duration: '1m' },
      { target: 40, duration: '1m' },
      { target: 0,  duration: '30s' },
    ],
  },
},
```

![Código: options e thresholds](img/codigo-options-thresholds.png)

Os thresholds seguem o SLO do desafio (`avg <= 400` para duração e `rate <= 0.01` para erros), tanto no global quanto por endpoint. Eles falham de propósito, pois é essa falha que evidencia os problemas.

## 4. Evidências por endpoint

As métricas customizadas de cada endpoint (Trend, Counter, Rate e Gauge) estão definidas no início do teste:

![Código: imports e métricas customizadas](img/codigo-imports-metricas.png)

Em cada iteração, o teste chama os três endpoints, valida o status com `check` e registra as métricas:

![Código: função default](img/codigo-default.png)

Saída do k6 com as métricas customizadas e os dados de execução:

![Métricas customizadas e de execução](img/metricas-customizadas.png)

### 4.1 `GET /products` (lentidão)

**Requisição realizada** (`helpers/requests/getProducts.js`):

```javascript
http.get(`${baseUrl}/products`, {
  headers: { Authorization: `Bearer ${token}` }
})
```

**Métricas** (`get_products_duration`):

| Métrica | Valor |
| --- | --- |
| Média | 772,91ms |
| Mediana | 802,43ms |
| p(90) | 2,50s |
| p(95) | 2,51s |
| Mínimo | 50,53ms |
| Máximo | 2,52s |
| Requisições | 3417 |
| Taxa de erro | 0% |

**Threshold violado:** `get_products_duration: avg <= 400` (resultado: 772,91ms).

O endpoint responde com sucesso (status 200 em todas as chamadas), mas a média fica quase 2 vezes acima do SLO. O mínimo de ~50ms mostra que, com menos carga, ele responde rápido. A lentidão aparece quando a taxa de requisições aumenta.

### 4.2 `GET /search/products` (lentidão)

**Requisição realizada** (`helpers/requests/getSearchProducts.js`):

```javascript
http.get(`${baseUrl}/search/products?q=notebook`, {
  headers: { Authorization: `Bearer ${token}` }
})
```

**Métricas** (`get_search_products_duration`):

| Métrica | Valor |
| --- | --- |
| Média | 1185,58ms |
| Mediana | 2006,67ms |
| p(90) | 2018,13ms |
| p(95) | 2020,59ms |
| Mínimo | 54,09ms |
| Máximo | 2031,96ms |
| Requisições | 3417 |
| Taxa de erro | 0% |

**Threshold violado:** `get_search_products_duration: avg <= 400` (resultado: 1185,58ms).

A mediana de ~2s e o p(90) de ~2,02s mostram que a maior parte das respostas tem um atraso quase fixo de 2 segundos, e não apenas picos ocasionais. A média fica quase 3 vezes acima do SLO.

### 4.3 `GET /orders` (erros da aplicação)

**Requisição realizada** (`helpers/requests/getOrders.js`):

```javascript
http.get(`${baseUrl}/orders`, {
  headers: { Authorization: `Bearer ${token}` }
})
```

Trata-se de um `GET` sem body, com o mesmo token e headers que funcionam nos demais endpoints. Por isso a falha não vem de uma requisição inválida do teste.

**Métricas** (`get_orders_failed`):

| Métrica | Valor |
| --- | --- |
| Taxa de falha | **27,04%** (924 de 3417) |
| Check `get orders status is 200` | 72% de sucesso (2493 ok, 924 falhas) |
| Duração média | 58,04ms |
| Tamanho do body | mínimo de 55 bytes, máximo de 1753 bytes |

**Threshold violado:** `get_orders_failed: rate <= 0.01` (resultado: 27,04%).

**Resposta de erro registrada em log durante o teste** (com `console.log` temporário no teste):

```
INFO[0030] GET /orders -> 503 | {"error":"Falha temporária ao processar a solicitação"}  source=console
INFO[0033] GET /orders -> 503 | {"error":"Falha temporária ao processar a solicitação"}  source=console
INFO[0034] GET /orders -> 503 | {"error":"Falha temporária ao processar a solicitação"}  source=console
```

O status 503 é um erro do servidor (5xx), ou seja, erro da aplicação. Alguns indícios reforçam isso:

- A duração média de ~58ms mostra que o erro volta rápido, sem demora.
- O menor body observado tem 55 caracteres, o mesmo tamanho do JSON de erro acima, contra 1753 de uma resposta normal.

![GET /orders 503](img/get-orders-503.png)

## 5. Resultado geral da execução

| Métrica | Valor |
| --- | --- |
| `http_req_duration` (média global) | 672,11ms (SLO: 400ms) |
| `http_req_failed` (global) | 9,01% (924 de 10252) (SLO: 1%) |
| Total de requisições | 10252 (~57 req/s) |
| Iterações concluídas | 3417 (~19 it/s) |
| Iterações descartadas (`dropped_iterations`) | 107 |
| VUs ativos no pico | 153 |
| Duração média da iteração | 2,01s (máximo de 4,62s) |
| Taxa pedida no pico | 40 it/s |

A taxa atingida (~19 it/s em média) ficou abaixo da pedida no pico, a duração das iterações subiu e houve iterações descartadas. Isso indica que a API não acompanhou o ritmo e saturou com o aumento da carga.

Thresholds que falharam: `get_orders_failed`, `get_products_duration`, `get_search_products_duration`, `http_req_duration` e `http_req_failed`.

Relatório do web dashboard do k6 (`reports/bonus.html`), com a taxa de requisições, o p(95) da duração e a taxa de falhas ao longo do tempo:

![Web dashboard: visão geral](img/dashboard-overview.png)

Leitura do gráfico (valores aproximados):

- **Taxa de falhas (roxo):** aparece logo no início, com poucas dezenas de requisições por segundo, e sobe junto com a carga até chegar perto de 18% no pico.
- **Duração p(95) (azul):** fica baixa no começo e dá um salto para cerca de 2s quando a taxa chega a algo em torno de 55 a 60 req/s, permanecendo nesse patamar até o fim da rampa.
- **VUs:** crescem até aproximadamente 150 no pico, porque as iterações demoram mais e ocupam os VUs por mais tempo (sinal de saturação da API).
- **Taxa de requisições (verde):** acompanha a rampa até cerca de 100 req/s e depois cai na descida.

## 6. Comparação com carga baixa

Para mostrar que os problemas dependem da carga, o mesmo trio de endpoints foi testado no modelo fechado (10 VUs, com `sleep(0.5)`, cerca de 15 req/s):

| Endpoint | Carga baixa (~15 req/s) | Carga alta (até ~120 req/s) |
| --- | --- | --- |
| `GET /products` | 59,9ms, 0% de erro | 772,91ms, 0% de erro |
| `GET /search/products` | 64,4ms, 0% de erro | 1185,58ms, 0% de erro |
| `GET /orders` | 56,0ms, 0% de erro | 58,04ms, **27,04% de erro (503)** |

Sob carga baixa os três endpoints ficam dentro do SLO. Sob carga alta, dois ficam lentos e um passa a falhar.

## 7. Como reproduzir

```bash
k6 run tests/bonus.js
```

Para gerar o relatório do web dashboard dessa execução:

```bash
K6_WEB_DASHBOARD=true K6_WEB_DASHBOARD_EXPORT=reports/bonus.html k6 run tests/bonus.js
```

## 8. Conclusão

Foram encontrados **três endpoints** fora do SLO:

- `GET /products` e `GET /search/products` ultrapassam o limite de 400ms de duração média sob carga (773ms e 1,19s).
- `GET /orders` ultrapassa o limite de 1% de erros, retornando HTTP 503 (erro da aplicação) em cerca de 27% das requisições.

Esses problemas só aparecem quando a taxa de requisições aumenta, e por isso o modelo aberto foi essencial para reproduzi-los.