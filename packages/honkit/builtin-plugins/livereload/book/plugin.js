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

    // "//localhost:35729/livereload.js" is a script of the livereload server.
    // The page can be on another host, so the server is the host of the script, not of the page.
    function getServerOfScript() {
        if (!script || !script.src) {
            return undefined;
        }
        var url = new URL(script.src, location.href);
        if (url.pathname !== "/livereload.js" || (url.protocol !== "http:" && url.protocol !== "https:")) {
            return undefined;
        }
        return (url.protocol === "https:" ? "wss://" : "ws://") + url.host;
    }

    // "ws://localhost:35729" of the page that `honkit serve` built
    function getServerOfPage(port) {
        return (location.protocol === "https:" ? "wss://" : "ws://") + location.hostname + ":" + port;
    }

    function connect(server) {
        var socket = new WebSocket(server + "/livereload");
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
                connect(server);
            }, RECONNECT_DELAY_MS);
        };
    }

    function start(server) {
        if (connected) {
            return;
        }
        connected = true;
        connect(server);
    }

    var serverOfScript = getServerOfScript();
    if (serverOfScript) {
        start(serverOfScript);
        return;
    }
    // The theme passes "pluginsConfig" of the book with the "start" event.
    // A theme without the "gitbook" module can not pass the port, so the default port is used.
    if (typeof window.require === "function") {
        window.require(["gitbook"], function (gitbook) {
            gitbook.events.bind("start", function (e, pluginsConfig) {
                var port = pluginsConfig && pluginsConfig.livereload && pluginsConfig.livereload.port;
                start(getServerOfPage(port || DEFAULT_PORT));
            });
        });
    } else {
        start(getServerOfPage(DEFAULT_PORT));
    }
})();
