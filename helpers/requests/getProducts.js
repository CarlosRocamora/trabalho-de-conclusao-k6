import http from 'k6/http';

const baseUrl = __ENV.BASE_URL || 'http://localhost:3000';

function getProducts(token) {
    return http.get(
        `${baseUrl}/products`,
        {
            headers: {
                Authorization: `Bearer ${token}`
            }
        }
    )
}

export default getProducts