const settingsButton = document.querySelector("button.open-preferences");

function show(enabled) {
    document.body.classList.toggle("state-on", enabled === true);
    document.body.classList.toggle("state-off", enabled === false);
    settingsButton.innerText = "Quit and Open Safari Settings…";
}

settingsButton.addEventListener("click", () => {
    webkit.messageHandlers.controller.postMessage("open-preferences");
});
