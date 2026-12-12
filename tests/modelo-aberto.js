import exec from 'k6/execution';

import { check } from 'k6';
import { SharedArray } from 'k6/data';
import { Trend, Counter, Rate, Gauge } from 'k6/metrics';

import performLogin from '../helpers/requests/postLogin.js'
import registerUser from '../helpers/requests/postRegister.js'
import authenticatedUser from '../helpers/requests/getAuthenticatedUser.js'
import createProduct from '../helpers/requests/postProducts.js'

const postRegisterDuration = new Trend('post_register_duration');
const postRegisterReqs = new Counter('post_register_reqs');
const postRegisterFailed = new Rate('post_register_failed');
const postRegisterLastBodyLength = new Gauge('post_register_last_body_length');

const getAuthenticatedUserDuration = new Trend('get_authenticated_user_duration');
const getAuthenticatedUserReqs = new Counter('get_authenticated_user_reqs');
const getAuthenticatedUserFailed = new Rate('get_authenticated_user_failed');
const getAuthenticatedUserLastBodyLength = new Gauge('get_authenticated_user_last_body_length');

const postProductsDuration = new Trend('post_products_duration');
const postProductsReqs = new Counter('post_products_reqs');
const postProductsFailed = new Rate('post_products_failed');
const postProductsLastBodyLength = new Gauge('post_products_last_body_length');

const products = new SharedArray('products', function () {
    return JSON.parse(open('../fixtures/products.json'));
});

export const options = {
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
            stages: [
                { target: 10, duration: '5s' },
                { target: 10, duration: '10s' },
                { target: 1, duration: '5s' },
            ],
        },
    },
    thresholds: {
        http_req_duration: ['avg <= 400'],
        http_req_failed: ['rate <= 0.01'],

        post_register_duration: ['avg <= 400'],
        post_register_failed: ['rate <= 0.01'],

        get_authenticated_user_duration: ['avg <= 400'],
        get_authenticated_user_failed: ['rate <= 0.01'],

        post_products_duration: ['avg <= 400'],
        post_products_failed: ['rate <= 0.01'],
    }
};

export function setup() {
    // POST LOGIN
    let resLogin = performLogin("admin@ecommerce.local", "123456")
    return resLogin.json('token')
}

export default function (data) {
    // POST REGISTER USER
    const userEmail = `user_${exec.vu.idInTest}_${exec.vu.iterationInInstance}_${Date.now()}@qa.com`

    let resRegister = registerUser(`User ${Date.now()}`, userEmail, "123456")
    check(resRegister, { "register status is 201": (r) => r.status === 201 });
    postRegisterDuration.add(resRegister.timings.duration);
    postRegisterReqs.add(1);
    postRegisterFailed.add(resRegister.status < 200 || resRegister.status >= 400);
    postRegisterLastBodyLength.add(resRegister.body.length);

    // GET AUTHENTICATED USER
    let resAuthenticatedUser = authenticatedUser(data)
    check(resAuthenticatedUser, { "authenticated user status is 200": (r) => r.status === 200 });
    getAuthenticatedUserDuration.add(resAuthenticatedUser.timings.duration);
    getAuthenticatedUserReqs.add(1);
    getAuthenticatedUserFailed.add(resAuthenticatedUser.status < 200 || resAuthenticatedUser.status >= 400);
    getAuthenticatedUserLastBodyLength.add(resAuthenticatedUser.body.length);

    // POST CREATE PRODUCTS
    const product = products[Math.floor(Math.random() * products.length)];

    let resProducts = createProduct(product, data)
    check(resProducts, { "create product status is 201": (r) => r.status === 201 });
    postProductsDuration.add(resProducts.timings.duration);
    postProductsReqs.add(1);
    postProductsFailed.add(resProducts.status < 200 || resProducts.status >= 400);
    postProductsLastBodyLength.add(resProducts.body.length);
}
