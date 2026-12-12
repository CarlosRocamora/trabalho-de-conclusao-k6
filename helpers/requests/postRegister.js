import http from 'k6/http';

const baseUrl = __ENV.BASE_URL || 'http://localhost:3000';

function registerUser(name, email, password) {
    return http.post(
        `${baseUrl}/auth/register`,
        JSON.stringify({
            name,
            email,
            password
        }),
        {
            headers: { 'Content-Type': 'application/json' }
        }
    )
}

export default registerUser