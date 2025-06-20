const { Pool } = require('pg');

exports.handler = async (event, context) => {
    const data = JSON.parse(event.body);
    const { user_id, hwid } = data;

    const pool = new Pool({
        connectionString: process.env.NETLIFY_DATABASE_URL,
        ssl: true
    });

    try {
        const client = await pool.connect();
        const result = await client.query(
            'SELECT * FROM licenses WHERE user_id = $1 AND hwid = $2',
            [user_id, hwid]
        );
        client.release();

        if (result.rows.length === 0) {
            return {
                statusCode: 200,
                body: JSON.stringify({
                    status: "error",
                    message: "Лицензия не найдена"
                })
            };
        }

        const license = result.rows[0];
        const now = new Date();

        return {
            statusCode: 200,
            body: JSON.stringify({
                status: "ok",
                license_exp: license.expiry_date,
                is_banned: license.is_banned,
                is_destroy: license.is_destroy,
                is_admin: license.is_admin
            })
        };
    } catch (err) {
        return {
            statusCode: 500,
            body: JSON.stringify({
                status: "error",
                message: err.message
            })
        };
    }
};
