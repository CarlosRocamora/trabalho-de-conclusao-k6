import http from 'k6/http';

const baseUrl = __ENV.BASE_URL || 'http://localhost:3000';

function getSearchProducts(product, token) {
    return http.get(
        `${baseUrl}/search/products?q=${product}`,
        {
            headers: {
                Authorization: `Bearer ${token}`
            }
        }
    )
}

export default getSearchProducts