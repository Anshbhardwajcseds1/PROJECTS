const searchInput = document.getElementById("searchInput");
const voiceBtn = document.getElementById("voiceBtn");
const searchForm = document.getElementById("searchForm");
const message = document.getElementById("message");
const resultsBox = document.getElementById("results");
let activeSearch = 0;

async function fetchWikipediaResults(query) {
    const apiUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&format=json&origin=*`;
    const response = await fetch(apiUrl);

    if (!response.ok) {
        throw new Error(`Search request failed (${response.status})`);
    }

    const data = await response.json();
    if (!Array.isArray(data?.query?.search)) {
        throw new Error("Search service returned an invalid response");
    }
    return data.query.search;
}

function renderResults(results) {
    resultsBox.replaceChildren();

    if (!results || results.length === 0) {
        const card = document.createElement("article");
        card.className = "result-card";
        const snippet = document.createElement("p");
        snippet.className = "snippet";
        snippet.textContent = "No related results found for your search.";
        card.append(snippet);
        resultsBox.append(card);
        return;
    }

    const cards = results.map((item) => {
        const wikiUrl = `https://en.wikipedia.org/wiki/${encodeURIComponent(item.title.replace(/ /g, "_"))}`;
        const parsedSnippet = new DOMParser().parseFromString(item.snippet, "text/html");
        const card = document.createElement("article");
        const link = document.createElement("a");
        const url = document.createElement("p");
        const snippet = document.createElement("p");

        card.className = "result-card";
        link.href = wikiUrl;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = item.title;
        url.className = "url";
        url.textContent = wikiUrl;
        snippet.className = "snippet";
        snippet.textContent = parsedSnippet.body.textContent || "";
        card.append(link, url, snippet);
        return card;
    });

    resultsBox.append(...cards);
}

async function performSearch(event) {
    event?.preventDefault();
    const request = ++activeSearch;

    const query = searchInput.value.trim();

    if (query === "") {
        message.textContent = "Please enter something to search.";
        resultsBox.replaceChildren();
        searchInput.focus();
        return;
    }

    message.textContent = `Searching for "${query}"...`;
    resultsBox.replaceChildren();

    try {
        const results = await fetchWikipediaResults(query);
        if (request !== activeSearch) {
            return;
        }
        message.textContent = `Showing results for "${query}"`;
        renderResults(results);
    } catch (error) {
        if (request !== activeSearch) {
            return;
        }
        message.textContent = `Unable to search Wikipedia: ${error.message}. Please try again.`;
    }
}

searchForm.addEventListener("submit", performSearch);

voiceBtn.addEventListener("click", () => {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
        message.textContent = "Voice search is not supported in this browser. Type your search instead.";
        return;
    }

    const recognition = new Recognition();
    recognition.lang = "en-US";
    recognition.maxAlternatives = 1;
    voiceBtn.disabled = true;
    message.textContent = "Listening...";

    recognition.onresult = (event) => {
        searchInput.value = event.results[0][0].transcript;
        searchForm.requestSubmit();
    };
    recognition.onerror = (event) => {
        message.textContent = event.error === "not-allowed"
            ? "Microphone access was denied. Type your search instead."
            : `Voice search failed (${event.error}). Type your search instead.`;
    };
    recognition.onend = () => {
        voiceBtn.disabled = false;
    };

    try {
        recognition.start();
    } catch (error) {
        voiceBtn.disabled = false;
        message.textContent = `Voice search couldn't start: ${error.message}`;
    }
});

document.querySelectorAll(".chip").forEach((button) => {
    button.addEventListener("click", () => {
        searchInput.value = button.dataset.query;
        searchForm.requestSubmit();
    });
});