// VR DJ Controller System
class VRDJController {
    constructor() {
        this.audioContext = null;
        this.deck1 = { audio: null, gainNode: null, analyser: null, playing: false, volume: 0.7 };
        this.deck2 = { audio: null, gainNode: null, analyser: null, playing: false, volume: 0.7 };
        this.masterGain = null;
        this.crossfaderValue = 0.5; // 0 = deck1 only, 1 = deck2 only, 0.5 = balanced
        this.visualizerBars = [];
        
        this.init();
    }

    async init() {
        // Initialize Web Audio Context
        this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
        this.masterGain = this.audioContext.createGain();
        this.masterGain.connect(this.audioContext.destination);
        
        this.setupEventListeners();
        this.createVisualizer();
        
        // Resume audio context on user interaction
        document.addEventListener('click', () => {
            if (this.audioContext.state === 'suspended') {
                this.audioContext.resume();
            }
        });
    }

    setupEventListeners() {
        // Deck 1 Controls
        document.getElementById('play1-btn').addEventListener('click', () => this.playDeck(1));
        document.getElementById('pause1-btn').addEventListener('click', () => this.pauseDeck(1));
        document.getElementById('stop1-btn').addEventListener('click', () => this.stopDeck(1));
        
        // Deck 2 Controls  
        document.getElementById('play2-btn').addEventListener('click', () => this.playDeck(2));
        document.getElementById('pause2-btn').addEventListener('click', () => this.pauseDeck(2));
        document.getElementById('stop2-btn').addEventListener('click', () => this.stopDeck(2));
        
        // Master Volume
        document.getElementById('master-volume').addEventListener('input', (e) => {
            const volume = e.target.value / 100;
            this.masterGain.gain.setValueAtTime(volume, this.audioContext.currentTime);
        });

        // VR Controller interactions
        document.addEventListener('raycaster-intersection', (e) => {
            if (e.detail.els[0]) {
                e.detail.els[0].setAttribute('material', 'emissiveIntensity: 0.8');
            }
        });

        document.addEventListener('raycaster-intersection-cleared', (e) => {
            if (e.detail.el) {
                e.detail.el.setAttribute('material', 'emissiveIntensity: 0.3');
            }
        });
    }

    createVisualizer() {
        const container = document.getElementById('bars-container');
        const numBars = 64;
        
        for (let i = 0; i < numBars; i++) {
            const bar = document.createElement('a-box');
            const x = (i - numBars/2) * 0.2;
            bar.setAttribute('position', `${x} 0 0`);
            bar.setAttribute('width', '0.15');
            bar.setAttribute('height', '0.1');
            bar.setAttribute('depth', '0.15');
            bar.setAttribute('color', `hsl(${(i/numBars) * 360}, 70%, 50%)`);
            bar.setAttribute('material', 'emissive: #221122; emissiveIntensity: 0.3');
            container.appendChild(bar);
            this.visualizerBars.push(bar);
        }
        
        this.animateVisualizer();
    }

    animateVisualizer() {
        if (this.deck1.analyser || this.deck2.analyser) {
            const dataArray = new Uint8Array(64);
            
            // Get combined audio data from both decks
            if (this.deck1.analyser && this.deck1.playing) {
                this.deck1.analyser.getByteFrequencyData(dataArray);
            }
            
            if (this.deck2.analyser && this.deck2.playing) {
                const data2 = new Uint8Array(64);
                this.deck2.analyser.getByteFrequencyData(data2);
                // Combine the data
                for (let i = 0; i < dataArray.length; i++) {
                    dataArray[i] = Math.max(dataArray[i], data2[i]);
                }
            }
            
            // Update visualizer bars
            for (let i = 0; i < this.visualizerBars.length; i++) {
                const height = (dataArray[i] / 255) * 5 + 0.1;
                this.visualizerBars[i].setAttribute('height', height);
                this.visualizerBars[i].setAttribute('position', 
                    `${(i - this.visualizerBars.length/2) * 0.2} ${height/2} 0`);
                
                const intensity = (dataArray[i] / 255) * 2;
                this.visualizerBars[i].setAttribute('material', 
                    `emissiveIntensity: ${Math.max(0.3, intensity)}`);
            }
        }
        
        requestAnimationFrame(() => this.animateVisualizer());
    }

    async loadAudioFromFile(file, deckNumber) {
        const arrayBuffer = await file.arrayBuffer();
        const audioBuffer = await this.audioContext.decodeAudioData(arrayBuffer);
        this.setupDeck(deckNumber, audioBuffer);
    }

    async loadAudioFromURL(url, deckNumber) {
        try {
            const response = await fetch(url);
            const arrayBuffer = await response.arrayBuffer();
            const audioBuffer = await this.audioContext.decodeAudioData(arrayBuffer);
            this.setupDeck(deckNumber, audioBuffer);
        } catch (error) {
            alert('Error loading audio from URL: ' + error.message);
        }
    }

    setupDeck(deckNumber, audioBuffer) {
        const deck = deckNumber === 1 ? this.deck1 : this.deck2;
        
        // Stop existing audio
        if (deck.audio) {
            deck.audio.stop();
        }
        
        // Create new audio source
        deck.audio = this.audioContext.createBufferSource();
        deck.audio.buffer = audioBuffer;
        deck.audio.loop = true;
        
        // Create gain node for volume control
        deck.gainNode = this.audioContext.createGain();
        deck.gainNode.gain.setValueAtTime(deck.volume, this.audioContext.currentTime);
        
        // Create analyser for visualizer
        deck.analyser = this.audioContext.createAnalyser();
        deck.analyser.fftSize = 128;
        
        // Connect audio graph
        deck.audio.connect(deck.analyser);
        deck.analyser.connect(deck.gainNode);
        deck.gainNode.connect(this.masterGain);
        
        deck.playing = false;
        
        console.log(`Track loaded to Deck ${deckNumber}`);
    }

    playDeck(deckNumber) {
        const deck = deckNumber === 1 ? this.deck1 : this.deck2;
        const vinyl = document.getElementById(`vinyl${deckNumber}`);
        
        if (deck.audio && !deck.playing) {
            deck.audio.start();
            deck.playing = true;
            vinyl.emit(`play${deckNumber}`);
            console.log(`Playing Deck ${deckNumber}`);
        }
    }

    pauseDeck(deckNumber) {
        const deck = deckNumber === 1 ? this.deck1 : this.deck2;
        const vinyl = document.getElementById(`vinyl${deckNumber}`);
        
        if (deck.audio && deck.playing) {
            vinyl.emit(`pause${deckNumber}`);
            console.log(`Paused Deck ${deckNumber}`);
        }
    }

    stopDeck(deckNumber) {
        const deck = deckNumber === 1 ? this.deck1 : this.deck2;
        const vinyl = document.getElementById(`vinyl${deckNumber}`);
        
        if (deck.audio && deck.playing) {
            deck.audio.stop();
            deck.playing = false;
            vinyl.emit(`pause${deckNumber}`);
            
            // Recreate the audio source for next play
            if (deck.audio.buffer) {
                const buffer = deck.audio.buffer;
                setTimeout(() => {
                    this.setupDeck(deckNumber, buffer);
                }, 100);
            }
            
            console.log(`Stopped Deck ${deckNumber}`);
        }
    }
}

// Global functions for UI
window.loadTrack = function(deckNumber) {
    const fileInput = document.getElementById(`file${deckNumber}`);
    const urlInput = document.getElementById(`url${deckNumber}`);
    
    if (fileInput.files[0]) {
        djController.loadAudioFromFile(fileInput.files[0], deckNumber);
    } else if (urlInput.value.trim()) {
        djController.loadAudioFromURL(urlInput.value.trim(), deckNumber);
    } else {
        alert('Please select a file or enter a URL');
    }
};

// Initialize DJ Controller
let djController;
document.addEventListener('DOMContentLoaded', () => {
    djController = new VRDJController();
});

// A-Frame custom components for enhanced VR interactions
AFRAME.registerComponent('dj-controls', {
    init: function () {
        this.el.addEventListener('click', function (evt) {
            // Enhanced click feedback
            evt.target.setAttribute('material', 'emissiveIntensity: 1.0');
            setTimeout(() => {
                evt.target.setAttribute('material', 'emissiveIntensity: 0.3');
            }, 200);
        });
    }
});

// Apply dj-controls to all clickable elements
document.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => {
        const clickables = document.querySelectorAll('.clickable');
        clickables.forEach(el => {
            el.setAttribute('dj-controls', '');
        });
    }, 1000);
});

