import http from 'k6/http';

const baseUrl = __ENV.BASE_URL || 'http://localhost:3000';

function authenticatedUser(token) {
    return http.get(
        `${baseUrl}/auth/me`,
        {
            headers: {
                Authorization: `Bearer ${token}`
            }
        }
    )
}

export default authenticatedUser