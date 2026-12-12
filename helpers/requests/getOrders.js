import http from 'k6/http';

const baseUrl = __ENV.BASE_URL || 'http://localhost:3000';

function getOrders(token) {
    return http.get(
        `${baseUrl}/orders`,
        {
            headers: {
                Authorization: `Bearer ${token}`
            }
        }
    )
}

export default getOrders