import http from 'k6/http';

const baseUrl = __ENV.BASE_URL || 'http://localhost:3000';

function performLogin(email, password) {
    return http.post(
        `${baseUrl}/auth/login`,
        JSON.stringify({
            email,
            password
        }),
        {
            headers: { 'Content-Type': 'application/json' }
        }
    )
}

export default performLogin