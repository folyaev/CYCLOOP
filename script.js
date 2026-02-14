document.addEventListener('DOMContentLoaded', () => {
    const rhythmContainer = document.getElementById('rhythm-container');
    const lyricInput = document.getElementById('lyric-input');
    let beats = [];

    // Initialize the structure for beats and subdivisions
    for (let i = 0; i < 4; i++) {
        beats.push({
            subdivisions: [
                { active: true, lyric: '' },
                { active: true, lyric: '' },
                { active: true, lyric: '' },
                { active: true, lyric: '' }
            ]
        });
    }

    // Function to toggle the active state of a subdivision
    function toggleSubdivisionActive(beatIndex, subdivisionIndex) {
        const subdivision = beats[beatIndex].subdivisions[subdivisionIndex];
        subdivision.active = !subdivision.active;
        syncLyricsToBeats(); // Update lyrics mapping
        renderRhythmGrid(); // Refresh the display
    }

    // Function to render the rhythm grid
    function renderRhythmGrid() {
        rhythmContainer.innerHTML = ''; // Clear the container
        beats.forEach((beat, beatIndex) => {
            const beatElement = document.createElement('div');
            beatElement.className = 'beat';
            beat.subdivisions.forEach((subdivision, subdivisionIndex) => {
                const subdivisionElement = document.createElement('div');
                subdivisionElement.className = `subdivision ${subdivision.active ? 'active' : ''}`;
                subdivisionElement.textContent = subdivision.lyric; // Display the lyric if any
                subdivisionElement.addEventListener('click', () => toggleSubdivisionActive(beatIndex, subdivisionIndex));
                beatElement.appendChild(subdivisionElement);
            });
            rhythmContainer.appendChild(beatElement);
        });
    }

    // Function to synchronize the input lyrics with the active beat subdivisions
    function syncLyricsToBeats() {
        const lyrics = lyricInput.value.split(/\s+/); // Split the input by spaces
        let syllableIndex = 0;

        beats.forEach((beat) => {
            beat.subdivisions.forEach((subdivision) => {
                // Assign lyrics to active subdivisions only
                if (subdivision.active) {
                    subdivision.lyric = lyrics[syllableIndex] || '';
                    syllableIndex++;
                } else {
                    subdivision.lyric = '';
                }
            });
        });
    }

    // Attach an input event listener to the lyric input
    lyricInput.addEventListener('input', () => {
        syncLyricsToBeats();
        renderRhythmGrid();
    });

    // Render the initial rhythm grid
    renderRhythmGrid();
});
