import { check } from 'k6';
import { Trend, Counter, Rate, Gauge } from 'k6/metrics';

import performLogin from '../helpers/requests/postLogin.js'
import getProducts from '../helpers/requests/getProducts.js'
import getSearchProducts from '../helpers/requests/getSearchProducts.js'
import getOrders from '../helpers/requests/getOrders.js'

// BONUS: endpoints que violam o SLO (media <= 400ms e erros <= 1%)
// Lentos: GET /products e GET /search/products
// Com erro: GET /orders
// Os thresholds abaixo seguem o SLO e sao esperados FALHAR, pois evidenciam os problemas da API.

const getProductsDuration = new Trend('get_products_duration');
const getProductsReqs = new Counter('get_products_reqs');
const getProductsFailed = new Rate('get_products_failed');
const getProductsLastBodyLength = new Gauge('get_products_last_body_length');

const getSearchProductsDuration = new Trend('get_search_products_duration');
const getSearchProductsReqs = new Counter('get_search_products_reqs');
const getSearchProductsFailed = new Rate('get_search_products_failed');
const getSearchProductsLastBodyLength = new Gauge('get_search_products_last_body_length');

const getOrdersDuration = new Trend('get_orders_duration');
const getOrdersReqs = new Counter('get_orders_reqs');
const getOrdersFailed = new Rate('get_orders_failed');
const getOrdersLastBodyLength = new Gauge('get_orders_last_body_length');

export const options = {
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
                { target: 0, duration: '30s' },
            ],
        },
    },
    thresholds: {
        http_req_duration: ['avg <= 400'],
        http_req_failed: ['rate <= 0.01'],

        get_products_duration: ['avg <= 400'],
        get_products_failed: ['rate <= 0.01'],

        get_search_products_duration: ['avg <= 400'],
        get_search_products_failed: ['rate <= 0.01'],

        get_orders_duration: ['avg <= 400'],
        get_orders_failed: ['rate <= 0.01'],
    }
};

export function setup() {
    // POST LOGIN
    const resLogin = performLogin("admin@ecommerce.local", "123456")
    return resLogin.json('token')
}

export default function (data) {
    // GET PRODUCTS (lento)
    let resProducts = getProducts(data)
    check(resProducts, { "get products status is 200": (r) => r.status === 200 });
    getProductsDuration.add(resProducts.timings.duration);
    getProductsReqs.add(1);
    getProductsFailed.add(resProducts.status < 200 || resProducts.status >= 400);
    getProductsLastBodyLength.add(resProducts.body.length);

    // GET SEARCH PRODUCTS (lento)
    let resSearchProducts = getSearchProducts("notebook", data)
    check(resSearchProducts, { "search products status is 200": (r) => r.status === 200 });
    getSearchProductsDuration.add(resSearchProducts.timings.duration);
    getSearchProductsReqs.add(1);
    getSearchProductsFailed.add(resSearchProducts.status < 200 || resSearchProducts.status >= 400);
    getSearchProductsLastBodyLength.add(resSearchProducts.body.length);

    // GET ORDERS (com erro)
    let resOrders = getOrders(data)
    check(resOrders, { "get orders status is 200": (r) => r.status === 200 });
    getOrdersDuration.add(resOrders.timings.duration);
    getOrdersReqs.add(1);
    getOrdersFailed.add(resOrders.status < 200 || resOrders.status >= 400);
    getOrdersLastBodyLength.add(resOrders.body.length);
}