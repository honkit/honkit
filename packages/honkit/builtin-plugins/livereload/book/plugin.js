/*
    Reload the page when `honkit serve` has rebuilt the book.

    This script is loaded in two ways:
    - as an asset of the livereload plugin, in the pages that `honkit serve` builds
    - as "/livereload.js" of the livereload server, for a page that loads it with a <script>

    It talks the LiveReload protocol 7 with the server: http://livereload.com/api/protocol/
    1. open a WebSocket on "/livereload"
    2. send {"command":"hello"} and receive the "hello" of the server
    3. receive {"command":"reload","path":"..."} after a rebuild
*/
(function () {
    var DEFAULT_PORT = 35729;
    var RECONNECT_DELAY_MS = 1000;
    var script = document.currentScript;
    var connected = false;

    // "//localhost:35729/livereload.js" has the port of the livereload server in its URL
    function getPortOfScript() {
        if (!script || !script.src) {
            return undefined;
        }
        var url = new URL(script.src, location.href);
        return url.pathname === "/livereload.js" && url.port ? Number(url.port) : undefined;
    }

    function connect(port) {
        var protocol = location.protocol === "https:" ? "wss://" : "ws://";
        var socket = new WebSocket(protocol + location.hostname + ":" + port + "/livereload");
        socket.onopen = function () {
            socket.send(
                JSON.stringify({
                    command: "hello",
                    protocols: ["http://livereload.com/protocols/official-7"],
                    ver: "honkit"
                })
            );
        };
        socket.onmessage = function (event) {
            var message;
            try {
                message = JSON.parse(event.data);
            } catch {
                return;
            }
            if (message.command === "reload") {
                location.reload();
            }
        };
        // `honkit serve` was stopped. Connect again when it is started again.
        socket.onclose = function () {
            setTimeout(function () {
                connect(port);
            }, RECONNECT_DELAY_MS);
        };
    }

    function start(port) {
        if (connected) {
            return;
        }
        connected = true;
        connect(port || DEFAULT_PORT);
    }

    var portOfScript = getPortOfScript();
    if (portOfScript) {
        start(portOfScript);
        return;
    }
    // The theme passes "pluginsConfig" of the book with the "start" event.
    // A theme without the "gitbook" module can not pass the port, so the default port is used.
    if (typeof window.require === "function") {
        window.require(["gitbook"], function (gitbook) {
            gitbook.events.bind("start", function (e, pluginsConfig) {
                start(pluginsConfig && pluginsConfig.livereload && pluginsConfig.livereload.port);
            });
        });
    } else {
        start(DEFAULT_PORT);
    }
})();
