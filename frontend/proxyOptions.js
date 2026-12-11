const common_site_config = require('../../../sites/common_site_config.json');
const { webserver_port } = common_site_config;

export default {
	'^/(app|api|assets|files|private|printview|socket.io)': {
		target: `http://127.0.0.1:${webserver_port}`,
		ws: true,
		changeOrigin: true,
		router: function (req) {
			const site_name = req.headers.host.split(':')[0];
			// Prefer site hostname when present; fall back to loopback + default_site
			if (site_name === 'localhost' || site_name === '127.0.0.1') {
				return `http://127.0.0.1:${webserver_port}`;
			}
			return `http://${site_name}:${webserver_port}`;
		},
	},
};
