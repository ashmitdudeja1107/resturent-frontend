import React, { useState, useEffect, useRef } from 'react';
import io from 'socket.io-client';

const API_URL = 'http://localhost:5000';
const sessionId = 'session-' + Date.now();

const RestaurantBookingAgent = () => {

  const [isConnected, setIsConnected] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [conversationData, setConversationData] = useState({});
  const [currentBookings, setCurrentBookings] = useState([]);
  const [activeTab, setActiveTab] = useState('allBookings');
  const [notification, setNotification] = useState({ show: false, title: '', message: '', type: 'info' });
  const [interimTranscript, setInterimTranscript] = useState('Waiting for speech...');
  const [transcriptInput, setTranscriptInput] = useState('');
  const [weatherInfo, setWeatherInfo] = useState(null);
  const [selectedSeatingPreference, setSelectedSeatingPreference] = useState(null);
  const [filters, setFilters] = useState({ status: '', cuisine: '', date: '' });
  const [stats, setStats] = useState({});
  const [messages, setMessages] = useState([
    { text: "👋 Hello! Welcome to our restaurant. I'd be happy to help you book a table. How many guests will be dining with us?", sender: 'agent' }
  ]);


  const socketRef = useRef(null);
  const recognitionRef = useRef(null);
  const chatContainerRef = useRef(null);


  useEffect(() => {
    console.log('🔌 Initializing Socket.IO...');
    
    socketRef.current = io(API_URL, {
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 5,
      reconnectionDelay: 1000
    });

    socketRef.current.on('connect', () => {
      console.log('✅ Socket connected:', socketRef.current.id);
      setIsConnected(true);
      socketRef.current.emit('join', { sessionId, userName: 'Guest User' });
    });

    socketRef.current.on('disconnect', () => {
      console.log('❌ Socket disconnected');
      setIsConnected(false);
    });

    socketRef.current.on('joined', (data) => {
      showNotification('Connected', 'Successfully connected!', 'success');
    });

    socketRef.current.on('booking-created', (data) => {
      showNotification('New Booking', data.message, 'success');
      loadBookings();
    });

    socketRef.current.on('booking-updated', (data) => {
      showNotification('Updated', data.message, 'info');
      loadBookings();
    });

    socketRef.current.on('booking-cancelled', (data) => {
      showNotification('Cancelled', data.message, 'warning');
      loadBookings();
    });

    socketRef.current.on('stats-update', () => {
      if (activeTab === 'stats') {
        loadStatistics();
      }
    });

    socketRef.current.on('weather-recommendation', (data) => {
      if (data.sessionId === sessionId) {
        displayWeatherInfo(data.weather, data.message);
      }
    });

    return () => {
      if (socketRef.current) {
        socketRef.current.disconnect();
      }
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
      window.speechSynthesis.cancel();
    };
  }, []);


  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      showError('Speech recognition not supported');
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'en-US';

    recognition.onstart = () => {
      setIsListening(true);
    };

    recognition.onresult = (event) => {
      let interim = '';
      let final = '';

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          final += transcript;
        } else {
          interim += transcript;
        }
      }

      if (interim) {
        setInterimTranscript('💬 ' + interim);
        if (socketRef.current?.connected) {
          socketRef.current.emit('voice-transcript', {
            sessionId,
            transcript: interim,
            isFinal: false
          });
        }
      }

      if (final) {
        setInterimTranscript('Waiting for speech...');
        if (socketRef.current?.connected) {
          socketRef.current.emit('voice-transcript', {
            sessionId,
            transcript: final.trim(),
            isFinal: true
          });
        }
        handleFinalTranscript(final.trim());
      }
    };

    recognition.onerror = (event) => {
      console.error('Speech error:', event.error);
      showError('Speech recognition error');
      stopListening();
    };

    recognition.onend = () => {
      if (isListening && !isProcessing) {
        try {
          recognition.start();
        } catch (error) {
          stopListening();
        }
      } else {
        stopListening();
      }
    };

    recognitionRef.current = recognition;


    setTimeout(() => {
      speak("Hello! Welcome to our restaurant. I'd be happy to help you book a table. How many guests will be dining with us?");
    }, 1000);


    loadBookings();
    loadStatistics();
  }, []);


  useEffect(() => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
  }, [messages]);


  useEffect(() => {
    if (notification.show) {
      const timer = setTimeout(() => {
        setNotification({ ...notification, show: false });
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [notification]);


  const showNotification = (title, message, type = 'info') => {
    setNotification({ show: true, title, message, type });
  };

  const showError = (message) => {
    showNotification('Error', message, 'warning');
  };

  const showSuccess = (message) => {
    showNotification('Success', message, 'success');
  };

  const speak = (text) => {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    const voices = window.speechSynthesis.getVoices();
    const englishVoice = voices.find(v => v.lang.startsWith('en'));
    if (englishVoice) utterance.voice = englishVoice;
    window.speechSynthesis.speak(utterance);
  };

  const addMessage = (text, sender) => {
    setMessages(prev => [...prev, { text, sender }]);
  };

  const stopListening = () => {
    setIsListening(false);
    setInterimTranscript('Waiting for speech...');
  };

  const toggleListening = () => {
    if (!recognitionRef.current) {
      showError('Speech recognition not available');
      return;
    }

    if (isListening) {
      recognitionRef.current.stop();
      stopListening();
    } else {
      try {
        recognitionRef.current.start();
        setIsListening(true);
      } catch (error) {
        showError('Could not start recognition');
      }
    }
  };

  const handleFinalTranscript = async (transcript) => {
    if (!transcript || isProcessing) return;
    setIsProcessing(true);
    if (recognitionRef.current) recognitionRef.current.stop();
    addMessage(transcript, 'user');
    
    if (socketRef.current?.connected) {
      socketRef.current.emit('agent-processing', { sessionId, status: 'processing' });
    }
    
    await processUserInput(transcript);
    setIsProcessing(false);
  };

  const processUserInput = async (text) => {
    try {
      const response = await fetch(`${API_URL}/api/agent/process`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, sessionId })
      });

      const data = await response.json();

      if (data.success) {
        addMessage(data.data.response, 'agent');
        speak(data.data.response);
        const newData = { ...conversationData, ...data.data.sessionData };
        setConversationData(newData);

        if (data.data.requiresAction === 'fetch_weather' && newData.dateText) {
          await fetchWeatherRecommendation(newData.dateText);
        }

        if (data.data.requiresAction === 'create_booking') {
          await createBooking();
        }
      }
    } catch (error) {
      console.error('Error:', error);
      showError('Processing failed');
    }
  };

  const fetchWeatherRecommendation = async (date) => {
    try {
      const response = await fetch(`${API_URL}/api/weather/recommendation`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date, city: 'Mumbai', sessionId })
      });

      const data = await response.json();

      if (data.success) {
        const newData = {
          ...conversationData,
          weatherInfo: data.data.weatherInfo,
          seatingPreference: data.data.seatingPreference
        };
        setConversationData(newData);
        addMessage(data.data.voiceMessage, 'agent');
        speak(data.data.voiceMessage);
        displayWeatherInfo(data.data.weatherInfo, data.data.voiceMessage);
      }
    } catch (error) {
      console.error('Weather error:', error);
    }
  };

  const displayWeatherInfo = (weather, recommendation) => {
    setWeatherInfo({ ...weather, recommendation });
  };

  const setSeatingPreference = async (pref) => {
    setSelectedSeatingPreference(pref);
    const newData = { ...conversationData, seatingPreference: pref };
    setConversationData(newData);

    try {
      const response = await fetch(`${API_URL}/api/agent/update-preference`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          sessionId, 
          seatingPreference: pref 
        })
      });

      const data = await response.json();
      
      if (data.success) {
        console.log('✅ Backend session updated with preference:', pref);
        showSuccess(`Seating preference set: ${pref}`);
      }
    } catch (error) {
      console.error('❌ Failed to update backend session:', error);
    }
  };

  const createBooking = async () => {
    try {
      const response = await fetch(`${API_URL}/api/agent/create-booking`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          weatherData: conversationData.weatherInfo,
          seatingPreference: selectedSeatingPreference || conversationData.seatingPreference
        })
      });

      const data = await response.json();

      if (data.success) {
        addMessage(data.data.response, 'agent');
        speak(data.data.response);
        setConversationData(data.data.booking);
        showSuccess(`Booking created! ID: ${data.data.booking.bookingId}`);
        setTimeout(() => loadBookings(), 1000);
      } else {
        showError(data.error || 'Failed to create booking');
      }
    } catch (error) {
      console.error('❌ Booking error:', error);
      showError('Failed to create booking');
    }
  };

  const loadBookings = async () => {
    try {
      const { status, cuisine, date } = filters;
      let url = `${API_URL}/api/bookings?limit=50`;
      if (status) url += `&status=${status}`;
      if (cuisine) url += `&cuisine=${cuisine}`;
      if (date) url += `&date=${date}`;

      const response = await fetch(url);
      const data = await response.json();

      if (data.success) {
        setCurrentBookings(data.data);
      }
    } catch (error) {
      console.error('Load bookings error:', error);
      showError('Failed to load bookings');
    }
  };

  const loadStatistics = async () => {
    try {
      const response = await fetch(`${API_URL}/api/bookings/stats`);
      const data = await response.json();

      if (data.success) {
        setStats(data.data);
      }
    } catch (error) {
      console.error('Load stats error:', error);
    }
  };

  const cancelBooking = async (bookingId) => {
    if (!window.confirm('Are you sure you want to cancel this booking?')) return;

    try {
      const response = await fetch(`${API_URL}/api/bookings/${bookingId}`, {
        method: 'DELETE'
      });

      const data = await response.json();

      if (data.success) {
        showSuccess('Booking cancelled successfully!');
        loadBookings();
      }
    } catch (error) {
      console.error('Cancel booking error:', error);
      showError('Failed to cancel booking');
    }
  };

  const viewBookingDetails = async (bookingId) => {
    try {
      const response = await fetch(`${API_URL}/api/bookings/${bookingId}`);
      const data = await response.json();

      if (data.success) {
        const booking = data.data;
        alert(`📋 Booking Details\n\nID: ${booking.bookingId}\nName: ${booking.customerName}\nGuests: ${booking.numberOfGuests}\nDate: ${new Date(booking.bookingDate).toLocaleDateString()}\nTime: ${booking.bookingTime}\nCuisine: ${booking.cuisinePreference}\nSeating: ${booking.seatingPreference}\nStatus: ${booking.status}`);
      }
    } catch (error) {
      console.error('View booking error:', error);
      showError('Failed to load booking details');
    }
  };

  const resetConversation = async () => {
    window.speechSynthesis.cancel();
    if (isListening && recognitionRef.current) recognitionRef.current.stop();

    try {
      await fetch(`${API_URL}/api/agent/reset`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId })
      });

      setMessages([
        { text: "👋 Hello! Welcome to our restaurant. I'd be happy to help you book a table. How many guests will be dining with us?", sender: 'agent' }
      ]);
      setConversationData({});
      setWeatherInfo(null);
      setSelectedSeatingPreference(null);
      setIsProcessing(false);
      setTranscriptInput('');
      setInterimTranscript('Waiting for speech...');

      speak("Let's start over. How many guests will be dining?");
    } catch (error) {
      console.error('Reset error:', error);
    }
  };

  const handleTranscriptSubmit = async (e) => {
    if (e.key === 'Enter') {
      const text = transcriptInput.trim();
      if (text && !isProcessing) {
        addMessage(text, 'user');
        setIsProcessing(true);
        setTranscriptInput('');
        await processUserInput(text);
        setIsProcessing(false);
      }
    }
  };

  const bookingFields = [
    { key: 'customerName', label: '👤 Name' },
    { key: 'numberOfGuests', label: '👥 Guests' },
    { key: 'dateText', label: '📅 Date' },
    { key: 'timeText', label: '🕐 Time' },
    { key: 'cuisinePreference', label: '🍽️ Cuisine' },
    { key: 'seatingPreference', label: '💺 Seating' },
    { key: 'specialRequests', label: '📝 Special' },
    { key: 'bookingId', label: '🆔 Booking ID' },
    { key: 'status', label: '✅ Status' }
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-600 to-indigo-800 p-5">
     
      <div className={`fixed top-5 right-5 px-5 py-2.5 rounded-full text-sm font-semibold z-50 flex items-center gap-2 shadow-lg ${
        isConnected ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
      }`}>
        <div className={`w-2.5 h-2.5 rounded-full animate-pulse ${isConnected ? 'bg-green-800' : 'bg-red-800'}`}></div>
        <span>{isConnected ? 'Connected' : 'Disconnected'}</span>
      </div>

    
      {notification.show && (
        <div className={`fixed top-20 right-5 p-5 bg-white rounded-lg shadow-lg max-w-sm z-40 animate-slide-in-right ${
          notification.type === 'success' ? 'border-l-4 border-green-500' :
          notification.type === 'warning' ? 'border-l-4 border-yellow-500' :
          'border-l-4 border-blue-500'
        }`}>
          <strong className="block text-lg">{notification.title}</strong>
          <p className="text-gray-700 mt-1">{notification.message}</p>
        </div>
      )}

      <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-5">
  
        <div className="bg-white rounded-2xl p-8 shadow-2xl">
          <h1 className="text-3xl font-bold text-center text-indigo-600 mb-2">🎙️ Restaurant Booking Agent</h1>
          <p className="text-center text-gray-600 mb-6">Speak naturally to book your table (Real-time enabled)</p>


          <div className={`text-center p-4 rounded-lg mb-4 font-semibold ${
            isListening ? 'bg-green-100 text-green-800 animate-pulse' :
            isProcessing ? 'bg-yellow-100 text-yellow-800' :
            'bg-gray-100 text-gray-700'
          }`}>
            {isListening ? '🎙️ Listening...' : isProcessing ? '⏳ Processing...' : 'Ready to listen...'}
          </div>

 
          <div className="p-3 bg-blue-50 rounded-lg italic text-blue-700 mb-4 min-h-[3rem] flex items-center justify-center">
            {interimTranscript}
          </div>

        
          <div ref={chatContainerRef} className="h-96 overflow-y-auto border-2 border-gray-200 rounded-lg p-5 mb-4 bg-gray-50">
            {messages.map((msg, index) => (
              <div
                key={index}
                className={`mb-4 p-4 rounded-xl max-w-[80%] animate-slide-in ${
                  msg.sender === 'user'
                    ? 'bg-indigo-600 text-white ml-auto'
                    : 'bg-gray-200 text-gray-800'
                }`}
              >
                {msg.text}
              </div>
            ))}
          </div>

   
          <input
            type="text"
            className="w-full p-4 border-2 border-gray-300 rounded-xl text-lg mb-3 focus:outline-none focus:border-indigo-600"
            value={transcriptInput}
            onChange={(e) => setTranscriptInput(e.target.value)}
            onKeyPress={handleTranscriptSubmit}
            placeholder="Or type your message here and press Enter..."
            disabled={isProcessing}
          />

         
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6">
            <button
              className={`p-4 rounded-xl font-semibold transition-all duration-300 ${
                isListening
                  ? 'bg-red-500 hover:bg-red-600 text-white'
                  : 'bg-indigo-600 hover:bg-indigo-700 text-white'
              } ${isProcessing ? 'opacity-50 cursor-not-allowed' : ''}`}
              onClick={toggleListening}
              disabled={isProcessing}
            >
              <span>{isListening ? '🔴' : '🎤'}</span> {isListening ? 'Listening...' : 'Start Speaking'}
            </button>
            <button
              className="p-4 rounded-xl font-semibold bg-gray-600 hover:bg-gray-700 text-white transition-all duration-300"
              onClick={resetConversation}
            >
              🔄 Reset Conversation
            </button>
          </div>


          {Object.keys(conversationData).length > 0 && (
            <div className="bg-gray-50 rounded-xl p-5 mt-6">
              <h2 className="text-xl font-bold text-indigo-600 mb-4 pb-2 border-b-2 border-indigo-600">📋 Current Booking</h2>
              <div className="space-y-3">
                {bookingFields.map(field => 
                  conversationData[field.key] && (
                    <div key={field.key} className="flex justify-between py-2 border-b border-gray-300 last:border-b-0">
                      <span className="font-semibold text-gray-700">{field.label}:</span>
                      <span className="text-gray-600">
                        {Array.isArray(conversationData[field.key]) 
                          ? conversationData[field.key].join(', ')
                          : String(conversationData[field.key])}
                      </span>
                    </div>
                  )
                )}
              </div>
            </div>
          )}

   
          {weatherInfo && (
            <div className="bg-gradient-to-r from-indigo-600 to-purple-600 text-white rounded-xl p-5 mt-6">
              <div className="text-5xl font-bold text-center mb-2">
                {weatherInfo.temperature?.toFixed(1)}°C
              </div>
              <div className="text-2xl text-center mb-4">
                {weatherInfo.description}
              </div>
              <div className="flex justify-around mt-6">
                <div className="text-center">
                  <div>💧 Humidity</div>
                  <div className="font-bold">{weatherInfo.humidity}%</div>
                </div>
                <div className="text-center">
                  <div>💨 Wind</div>
                  <div className="font-bold">{weatherInfo.windSpeed} km/h</div>
                </div>
              </div>
              <div className="mt-4 text-center text-sm">
                {weatherInfo.recommendation}
              </div>

       
              <div className="flex flex-col sm:flex-row gap-3 mt-6 justify-center">
                <button
                  type="button"
                  className="px-4 py-3 rounded-lg bg-green-500 hover:bg-green-600 text-white font-semibold transition-all duration-300"
                  onClick={() => setSeatingPreference('outdoor')}
                >
                  🌤 Prefer Terrace / Outdoor
                </button>
                <button
                  type="button"
                  className="px-4 py-3 rounded-lg bg-gray-600 hover:bg-gray-700 text-white font-semibold transition-all duration-300"
                  onClick={() => setSeatingPreference('indoor')}
                >
                  🛋 Prefer Indoor
                </button>
              </div>
              {selectedSeatingPreference && (
                <div className="mt-3 text-center text-sm font-bold text-green-300">
                  ✅ You selected: {selectedSeatingPreference === 'outdoor' ? 'Terrace / Outdoor seating' : 'Indoor seating'}
                </div>
              )}
            </div>
          )}
        </div>

     
        <div className="bg-white rounded-2xl p-8 shadow-2xl">

          <div className="flex gap-3 mb-6 pb-4 border-b-2 border-gray-200">
            <button
              className={`px-6 py-3 text-lg font-semibold transition-all duration-300 border-b-3 ${
                activeTab === 'allBookings'
                  ? 'text-indigo-600 border-indigo-600'
                  : 'text-gray-500 border-transparent hover:text-gray-700'
              }`}
              onClick={() => setActiveTab('allBookings')}
            >
              📅 All Bookings
            </button>
            <button
              className={`px-6 py-3 text-lg font-semibold transition-all duration-300 border-b-3 ${
                activeTab === 'stats'
                  ? 'text-indigo-600 border-indigo-600'
                  : 'text-gray-500 border-transparent hover:text-gray-700'
              }`}
              onClick={() => setActiveTab('stats')}
            >
              📊 Statistics
            </button>
          </div>

          {activeTab === 'allBookings' ? (
            <div>
              <h2 className="text-2xl font-bold text-indigo-600 mb-6">All Bookings</h2>
              
   
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-8">
                <select 
                  className="p-3 border-2 border-gray-300 rounded-lg focus:outline-none focus:border-indigo-600"
                  value={filters.status} 
                  onChange={(e) => setFilters({...filters, status: e.target.value})}
                >
                  <option value="">All Status</option>
                  <option value="confirmed">Confirmed</option>
                  <option value="pending">Pending</option>
                  <option value="cancelled">Cancelled</option>
                  <option value="completed">Completed</option>
                </select>
                <select 
                  className="p-3 border-2 border-gray-300 rounded-lg focus:outline-none focus:border-indigo-600"
                  value={filters.cuisine} 
                  onChange={(e) => setFilters({...filters, cuisine: e.target.value})}
                >
                  <option value="">All Cuisines</option>
                  <option value="Italian">Italian</option>
                  <option value="Chinese">Chinese</option>
                  <option value="Indian">Indian</option>
                  <option value="Mexican">Mexican</option>
                  <option value="Japanese">Japanese</option>
                </select>
                <input 
                  type="date"
                  className="p-3 border-2 border-gray-300 rounded-lg focus:outline-none focus:border-indigo-600"
                  value={filters.date} 
                  onChange={(e) => setFilters({...filters, date: e.target.value})}
                />
                <button
                  className="p-3 rounded-lg bg-green-500 hover:bg-green-600 text-white font-semibold transition-all duration-300"
                  onClick={loadBookings}
                >
                  🔍 Filter
                </button>
              </div>


              <div className="max-h-[600px] overflow-y-auto pr-2">
                {currentBookings.length === 0 ? (
                  <div className="text-center text-gray-500 py-10">
                    No bookings found
                  </div>
                ) : (
                  currentBookings.map(booking => (
                    <div
                      key={booking.bookingId}
                      className={`bg-gray-50 rounded-xl p-5 mb-4 border-l-4 transition-all duration-300 hover:translate-x-1 hover:shadow-lg ${
                        booking.status === 'confirmed' ? 'border-l-green-500' :
                        booking.status === 'pending' ? 'border-l-yellow-500' :
                        'border-l-red-500'
                      }`}
                    >
                      <div className="flex justify-between items-center mb-4">
                        <span className="font-bold text-indigo-600">{booking.bookingId}</span>
                        <span className={`px-4 py-1.5 rounded-full text-xs font-bold uppercase ${
                          booking.status === 'confirmed' ? 'bg-green-100 text-green-800' :
                          booking.status === 'pending' ? 'bg-yellow-100 text-yellow-800' :
                          'bg-red-100 text-red-800'
                        }`}>
                          {booking.status}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm mb-4">
                        <div><strong>👤 Name:</strong> {booking.customerName}</div>
                        <div><strong>👥 Guests:</strong> {booking.numberOfGuests}</div>
                        <div><strong>📅 Date:</strong> {new Date(booking.bookingDate).toLocaleDateString()}</div>
                        <div><strong>🕐 Time:</strong> {booking.bookingTime}</div>
                        <div><strong>🍽️ Cuisine:</strong> {booking.cuisinePreference}</div>
                        <div><strong>💺 Seating:</strong> {booking.seatingPreference}</div>
                      </div>
                      {booking.specialRequests && (
                        <div className="mt-3 text-sm text-gray-600">📝 {booking.specialRequests}</div>
                      )}
                      <div className="flex gap-2 mt-4">
                        {booking.status !== 'cancelled' && (
                          <button
                            className="flex-1 p-2.5 rounded-lg bg-red-500 hover:bg-red-600 text-white text-sm font-semibold transition-all duration-300"
                            onClick={() => cancelBooking(booking.bookingId)}
                          >
                            ❌ Cancel
                          </button>
                        )}
                        <button
                          className="flex-1 p-2.5 rounded-lg bg-green-500 hover:bg-green-600 text-white text-sm font-semibold transition-all duration-300"
                          onClick={() => viewBookingDetails(booking.bookingId)}
                        >
                          👁️ View Details
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : (
            <div>
              <h2 className="text-2xl font-bold text-indigo-600 mb-6">Booking Statistics</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 mb-8">
                <div className="bg-gradient-to-r from-indigo-600 to-purple-600 text-white p-6 rounded-xl text-center">
                  <div className="text-sm opacity-90">Total Bookings</div>
                  <div className="text-4xl font-bold my-3">{stats.total || 0}</div>
                </div>
                <div className="bg-gradient-to-r from-indigo-600 to-purple-600 text-white p-6 rounded-xl text-center">
                  <div className="text-sm opacity-90">Confirmed</div>
                  <div className="text-4xl font-bold my-3">{stats.confirmed || 0}</div>
                </div>
                <div className="bg-gradient-to-r from-indigo-600 to-purple-600 text-white p-6 rounded-xl text-center">
                  <div className="text-sm opacity-90">Pending</div>
                  <div className="text-4xl font-bold my-3">{stats.pending || 0}</div>
                </div>
                <div className="bg-gradient-to-r from-indigo-600 to-purple-600 text-white p-6 rounded-xl text-center">
                  <div className="text-sm opacity-90">Cancelled</div>
                  <div className="text-4xl font-bold my-3">{stats.cancelled || 0}</div>
                </div>
              </div>
              {stats.popularCuisines && stats.popularCuisines.length > 0 && (
                <div>
                  <h3 className="text-xl font-bold text-gray-800 mb-4">🍽️ Popular Cuisines</h3>
                  {stats.popularCuisines.map(cuisine => (
                    <div
                      key={cuisine._id}
                      className="flex justify-between items-center p-4 bg-gray-50 rounded-lg mb-3"
                    >
                      <span className="font-medium">{cuisine._id}</span>
                      <span className="font-bold text-indigo-600">{cuisine.count} bookings</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default RestaurantBookingAgent;