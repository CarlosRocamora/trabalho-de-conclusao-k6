import http from 'k6/http';

const baseUrl = __ENV.BASE_URL || 'http://localhost:3000';

function createProduct(product, token) {
    return http.post(
        `${baseUrl}/products`,
        JSON.stringify(product),
        {
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`
            }
        }
    )
}

export default createProduct