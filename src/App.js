import React, { useState, useEffect } from 'react';
import { io } from 'socket.io-client';
import { initializeApp } from 'firebase/app';
import { getAuth, signInWithPopup, GoogleAuthProvider, signOut, onAuthStateChanged } from 'firebase/auth';

// Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyBa93VJg0nCsbl-jciLGgL8TrKyBdc3S5c",
  authDomain: "intern1-ebc8e.firebaseapp.com",
  projectId: "intern1-ebc8e",
  storageBucket: "intern1-ebc8e.appspot.com",
  messagingSenderId: "1018536934697",
  appId: "1:1018536934697:web:147ebe1c7d8d7113238b38"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

function App() {
  // Auth state
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  
  // State management
  const [activeTab, setActiveTab] = useState('dashboard');
  const [expenses, setExpenses] = useState([]);
  const [budget, setBudget] = useState(30000);
  const [usedBudget, setUsedBudget] = useState(0);
  const [daysLeft, setDaysLeft] = useState(0);
  const [notifications, setNotifications] = useState([]);
  const [socket, setSocket] = useState(null);
  const [isConnected, setIsConnected] = useState(false);
  const [allocationPlan, setAllocationPlan] = useState({});
  const [anomalies, setAnomalies] = useState([]);
  const [isEditingBudget, setIsEditingBudget] = useState(false);
  const [tempBudget, setTempBudget] = useState(budget);
  const [loading, setLoading] = useState({
    dashboard: false,
    allocation: false,
    upload: false,
    expenses: false,
    spendingAnalysis: false
  });
  const [error, setError] = useState(null);
  const [filterParams, setFilterParams] = useState({
    category: '',
    start_date: '',
    end_date: '',
    min_amount: '',
    max_amount: '',
    anomalies_only: false
  });
  const [spendingInsights, setSpendingInsights] = useState(null);

  // Auth state observer
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        setUser(user);
        // Initialize app data after successful authentication
        initializeAppData();
      } else {
        setUser(null);
      }
      setAuthLoading(false);
    });

    return () => unsubscribe();
  }, []);

  // Initialize app data after auth
  const initializeAppData = () => {
    // Initialize socket connection
    const newSocket = io('https://budget-backend-1-eguh.onrender.com', {
      autoConnect: false
    });
    
    setSocket(newSocket);
    
    // Connect to backend
    fetchDashboardData();
    fetchAllocationData();
  };

  // Google sign in
  const handleGoogleSignIn = async (isSignUp = false) => {
    try {
      setAuthLoading(true);
      const result = await signInWithPopup(auth, googleProvider);
      console.log(result._tokenResponse.idToken);
      setUser(result.user);
      
      setNotifications(prev => [
        ...prev,
        {
          id: Date.now(),
          type: 'success',
          message: `Successfully ${isSignUp ? 'signed up' : 'signed in'} with Google!`,
          timestamp: new Date()
        }
      ]);
    } catch (error) {
      setError(error.message);
      setNotifications(prev => [
        ...prev,
        {
          id: Date.now(),
          type: 'error',
          message: `Authentication failed: ${error.message}`,
          timestamp: new Date()
        }
      ]);
    } finally {
      setAuthLoading(false);
    }
  };

  // Sign out
  const handleSignOut = async () => {
    try {
      await signOut(auth);
      setUser(null);
      setNotifications(prev => [
        ...prev,
        {
          id: Date.now(),
          type: 'success',
          message: 'Successfully signed out!',
          timestamp: new Date()
        }
      ]);
    } catch (error) {
      setError(error.message);
      setNotifications(prev => [
        ...prev,
        {
          id: Date.now(),
          type: 'error',
          message: `Sign out failed: ${error.message}`,
          timestamp: new Date()
        }
      ]);
    }
  };

  // Fetch dashboard summary data
  const fetchDashboardData = async () => {
    setLoading(prev => ({ ...prev, dashboard: true }));
    setError(null);
    
    try {
      const response = await fetch('https://budget-backend-1-eguh.onrender.com/api/dashboard/summary');
      if (!response.ok) {
        throw new Error('Failed to fetch dashboard data');
      }
      
      const data = await response.json();
      
      // Update state with API data
      setBudget(data.budget_overview.total_budget);
      setUsedBudget(data.budget_overview.spent);
      setDaysLeft(data.budget_overview.predicted_depletion_days);
      setAnomalies(data.anomalies.items || []);
      
      // Set temp budget for editing
      setTempBudget(data.budget_overview.total_budget);
      
      // Show success notification
      setNotifications(prev => [
        ...prev,
        {
          id: Date.now(),
          type: 'success',
          message: 'Dashboard data loaded successfully!',
          timestamp: new Date()
        }
      ]);
    } catch (err) {
      setError(err.message);
      setNotifications(prev => [
        ...prev,
        {
          id: Date.now(),
          type: 'error',
          message: `Error loading dashboard: ${err.message} Please upload expense data to get started` ,
          timestamp: new Date()
        }
      ]);
    } finally {
      setLoading(prev => ({ ...prev, dashboard: false }));
    }
  };

  // Fetch allocation data
  const fetchAllocationData = async () => {
    setLoading(prev => ({ ...prev, allocation: true }));
    setError(null);
    
    try {
      const response = await fetch('https://budget-backend-1-eguh.onrender.com/api/allocations/smart?days=30');
      if (!response.ok) {
        throw new Error('Failed to fetch allocation data UPLOAD CSV FIRST');
      }
      
      const data = await response.json();
      
      // Transform API data to match frontend format
      const transformedAllocation = {};
      Object.keys(data).forEach(category => {
        if (data[category].current_spent !== undefined) {
          transformedAllocation[category.toLowerCase()] = {
            current: data[category].current_spent,
            suggested: data[category].recommended_budget
          };
        }
      });
      
      setAllocationPlan(transformedAllocation);
    } catch (err) {
      setError(err.message);
      setNotifications(prev => [
        ...prev,
        {
          id: Date.now(),
          type: 'error',
          message: `Error loading allocation data: ${err.message}`,
          timestamp: new Date()
        }
      ]);
    } finally {
      setLoading(prev => ({ ...prev, allocation: false }));
    }
  };

  // Fetch expenses with filters
  const fetchExpenses = async () => {
    setLoading(prev => ({ ...prev, expenses: true }));
    setError(null);

    // Construct query string from filterParams
    const params = new URLSearchParams();
    Object.keys(filterParams).forEach(key => {
      if (filterParams[key]) {
        params.append(key, filterParams[key]);
      }
    });

    try {
      const response = await fetch(`https://budget-backend-1-eguh.onrender.com/api/expenses/filter?${params}`);
      if (!response.ok) {
        throw new Error('Failed to fetch expenses');
      }
      
      const data = await response.json();
      setExpenses(data.expenses || []);
      
      // Show success notification
      setNotifications(prev => [
        ...prev,
        {
          id: Date.now(),
          type: 'success',
          message: 'Expenses loaded successfully!',
          timestamp: new Date()
        }
      ]);
    } catch (err) {
      setError(err.message);
      setNotifications(prev => [
        ...prev,
        {
          id: Date.now(),
          type: 'error',
          message: `Error loading expenses: ${err.message}`,
          timestamp: new Date()
        }
      ]);
    } finally {
      setLoading(prev => ({ ...prev, expenses: false }));
    }
  };

  // Handle file upload for spending analysis
  const handleGetSpendingInsights = async () => {
    setLoading(prev => ({ ...prev, spendingAnalysis: true }));
    setError(null);
    
    try {
      // First, get the filtered data from the expenses/filter endpoint
      const filterResponse = await fetch('https://budget-backend-1-eguh.onrender.com/api/expenses/filter');
      
      if (!filterResponse.ok) {
        const errorData = await filterResponse.json();
        throw new Error(errorData.detail || 'Failed to fetch expense data');
      }
      
      const filterData = await filterResponse.json();
      
      // Check if we have data to analyze
      if (!filterData.expenses || filterData.expenses.length === 0) {
        throw new Error('No expense data available for analysis');
      }
      
      // Send the filter data to the insights endpoint
      const insightsResponse = await fetch('https://budget-backend-1-eguh.onrender.com/api/predict/insights/spending_patterns', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(filterData),
      });
      
      if (!insightsResponse.ok) {
        const errorData = await insightsResponse.json();
        throw new Error(errorData.detail || 'Analysis failed');
      }
      
      const result = await insightsResponse.json();
      setSpendingInsights(result.insights);
      
      // Add notification for successful analysis
      setNotifications(prev => [
        ...prev,
        {
          id: Date.now(),
          type: 'success',
          message: 'Spending patterns analyzed successfully!',
          timestamp: new Date()
        }
      ]);
    } catch (err) {
      setError(err.message);
      setNotifications(prev => [
        ...prev,
        {
          id: Date.now(),
          type: 'error',
          message: `Analysis failed: ${err.message}`,
          timestamp: new Date()
        }
      ]);
    } finally {
      setLoading(prev => ({ ...prev, spendingAnalysis: false }));
    }
  };

  // Handle setting new budget
  const handleSetBudget = async () => {
    if (tempBudget > 0) {
      try {
        const response = await fetch('https://budget-backend-1-eguh.onrender.com/api/budget/set', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ budget: tempBudget }),
        });
        
        if (!response.ok) {
          throw new Error('Failed to set budget');
        }
        
        const result = await response.json();
        
        setBudget(tempBudget);
        setIsEditingBudget(false);
        
        // Refresh dashboard and allocation data
        fetchDashboardData();
        fetchAllocationData();
        
        // Show success notification
        setNotifications(prev => [
          ...prev,
          {
            id: Date.now(),
            type: 'success',
            message: result.message || `Budget updated to ${formatCurrency(tempBudget)}!`,
            timestamp: new Date()
          }
        ]);
      } catch (err) {
        setError(err.message);
        setNotifications(prev => [
          ...prev,
          {
            id: Date.now(),
            type: 'error',
            message: `Failed to set budget: ${err.message}`,
            timestamp: new Date()
          }
        ]);
      }
    }
  };

  const handleAddExpense = async (e) => {
    e.preventDefault();
    
    // Get form data
    const formData = new FormData(e.target);
    const expenseData = {
      category: formData.get('new_category'),
      description: formData.get('new_description'),
      amount: parseFloat(formData.get('new_amount')),
      date: formData.get('new_date')
    };
    
    // Validate required fields
    if (!expenseData.description || !expenseData.amount || !expenseData.date) {
      alert('Please fill in all required fields');
      return;
    }
    
    try {
      setLoading(prev => ({ ...prev, expenses: true }));
      
      const response = await fetch('https://budget-backend-1-eguh.onrender.com/api/expenses/add', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(expenseData)
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || 'Failed to add expense');
      }
      
      const result = await response.json();
      
      // Show success notification
      setNotifications(prev => [
        ...prev,
        {
          id: Date.now(),
          type: 'success',
          message: 'Expense added successfully!',
          timestamp: new Date()
        }
      ]);
      
      // Reset form
      e.target.reset();
      
      // Refresh expenses list
      await fetchExpenses();
      
      // Optionally show analysis results
      if (result.analysis) {
        console.log('Expense Analysis:', result.analysis);
      }
      
    } catch (error) {
      setError(error.message);
      setNotifications(prev => [
        ...prev,
        {
          id: Date.now(),
          type: 'error',
          message: `Error adding expense: ${error.message}`,
          timestamp: new Date()
        }
      ]);
    } finally {
      setLoading(prev => ({ ...prev, expenses: false }));
    }
  };

  // Handle filter changes
  const handleFilterChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFilterParams(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }));
  };

  // Apply filters
  const applyFilters = () => {
    fetchExpenses();
  };

  // Clear filters
  const clearFilters = () => {
    setFilterParams({
      category: '',
      start_date: '',
      end_date: '',
      min_amount: '',
      max_amount: '',
      anomalies_only: false
    });
    fetchExpenses();
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    
    setLoading(prev => ({ ...prev, upload: true }));
    setError(null);
    
    const formData = new FormData();
    formData.append('file', file);
    
    try {
      const response = await fetch('https://budget-backend-1-eguh.onrender.com/api/upload', {
        method: 'POST',
        body: formData,
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || 'Upload failed');
      }
      
      const result = await response.json();
      
      // Refresh data after successful upload
      fetchDashboardData();
      fetchAllocationData();
      fetchExpenses();
      
      // Add notification for successful upload
      setNotifications(prev => [
        ...prev,
        {
          id: Date.now(),
          type: 'success',
          message: result.message || 'Expense file processed successfully!',
          timestamp: new Date()
        }
      ]);
    } catch (err) {
      setError(err.message);
      setNotifications(prev => [
        ...prev,
        {
          id: Date.now(),
          type: 'error',
          message: `Upload failed: ${err.message}`,
          timestamp: new Date()
        }
      ]);
    } finally {
      setLoading(prev => ({ ...prev, upload: false }));
      // Clear file input
      e.target.value = '';
    }
  };

  // Format currency
  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 0
    }).format(amount);
  };

  // Calculate budget usage percentage
  const budgetPercentage = budget > 0 ? (usedBudget / budget) * 100 : 0;

  // Render spending insights
  const renderSpendingInsights = () => {
    if (!spendingInsights) return null;
    
    return (
      <div className="space-y-8 mt-6">
        {/* Summary */}
        <div className="bg-white rounded-xl shadow-md p-6">
          <h3 className="text-lg font-bold text-gray-800 mb-4">Analysis Summary</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-blue-50 p-4 rounded-lg">
              <div className="text-sm text-blue-600">Total Analyzed</div>
              <div className="text-2xl font-bold">{spendingInsights.summary.total_analyzed} transactions</div>
            </div>
            <div className="bg-green-50 p-4 rounded-lg">
              <div className="text-sm text-green-600">Total Amount</div>
              <div className="text-2xl font-bold">{formatCurrency(spendingInsights.summary.total_amount)}</div>
            </div>
            <div className="bg-purple-50 p-4 rounded-lg">
              <div className="text-sm text-purple-600">Date Range</div>
              <div className="text-lg font-medium">{spendingInsights.summary.date_range}</div>
            </div>
          </div>
        </div>
        
        {/* Category Insights */}
        <div className="bg-white rounded-xl shadow-md p-6">
          <h3 className="text-lg font-bold text-gray-800 mb-4">Category Analysis</h3>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Category</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Total</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Percentage</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Recommendation</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {spendingInsights.category_patterns.map((category, index) => (
                  <tr key={index}>
                    <td className="px-4 py-4 whitespace-nowrap text-sm font-medium text-gray-900 capitalize">
                      {category.category}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-500">
                      {formatCurrency(category.total)}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-500">
                      {category.percentage_of_total.toFixed(1)}%
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap">
                      <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${
                        category.recommendation.status === 'good' 
                          ? 'bg-green-100 text-green-800' 
                          : category.recommendation.status === 'warning'
                          ? 'bg-yellow-100 text-yellow-800'
                          : 'bg-red-100 text-red-800'
                      }`}>
                        {category.recommendation.status}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-sm text-gray-500">
                      {category.recommendation.message}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        
        {/* Day of Week Patterns */}
        <div className="bg-white rounded-xl shadow-md p-6">
          <h3 className="text-lg font-bold text-gray-800 mb-4">Day of Week Patterns</h3>
          <div className="grid grid-cols-1 md:grid-cols-7 gap-2">
            {spendingInsights.day_of_week_patterns.map((day, index) => (
              <div key={index} className="bg-gray-50 p-3 rounded-lg text-center">
                <div className="text-sm font-medium text-gray-600">{day.day}</div>
                <div className="text-lg font-bold mt-1">{formatCurrency(day.total)}</div>
                <div className="text-xs text-gray-500">{day.count} transactions</div>
              </div>
            ))}
          </div>
        </div>
        
        {/* Overall Recommendations */}
        <div className="bg-white rounded-xl shadow-md p-6">
          <h3 className="text-lg font-bold text-gray-800 mb-4">Overall Recommendations</h3>
          <div className="space-y-3">
            {spendingInsights.overall_recommendations.map((rec, index) => (
              <div key={index} className="flex items-start">
                <div className={`flex-shrink-0 h-5 w-5 rounded-full mt-1 ${
                  rec.startsWith('Priority') ? 'bg-red-500' : 
                  rec.startsWith('Monitor') ? 'bg-yellow-500' : 'bg-green-500'
                }`}></div>
                <p className="ml-3 text-sm text-gray-700">{rec}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  };

  // Render authentication page
  const renderAuthPage = () => {
    return (
      <div className="min-h-screen bg-gradient-to-br from-indigo-50 to-purple-100 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-xl p-8 w-full max-w-md">
          <div className="text-center mb-8">
            <div className="bg-indigo-600 p-3 rounded-xl inline-flex mb-4">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-10 w-10 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <h1 className="text-3xl font-bold text-gray-800 mb-2">Smart Budget Analyzer</h1>
            <p className="text-gray-600">Sign in to manage your expenses and budget</p>
          </div>
          
          {authLoading ? (
            <div className="flex justify-center items-center py-8">
              <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-indigo-600"></div>
            </div>
          ) : (
            <div className="space-y-4">
              <button
                onClick={() => handleGoogleSignIn(false)}
                className="w-full flex items-center justify-center gap-3 bg-white border border-gray-300 rounded-lg shadow-sm px-4 py-3 text-gray-700 font-medium hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
              >
                <svg className="w-5 h-5" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                </svg>
                Sign in with Google
              </button>
              
              <button
                onClick={() => handleGoogleSignIn(true)}
                className="w-full flex items-center justify-center gap-3 bg-indigo-600 text-white rounded-lg shadow-sm px-4 py-3 font-medium hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
              >
                <svg className="w-5 h-5" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                </svg>
                Sign up with Google
              </button>
            </div>
          )}
          
          <div className="mt-8 text-center text-sm text-gray-500">
            <p>By signing in, you agree to our Terms of Service and Privacy Policy</p>
          </div>
        </div>
      </div>
    );
  };

  // Render main app content
  const renderAppContent = () => {
    return (
      <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 text-gray-800">
        {/* Notification Center */}
        <div className="fixed top-4 right-4 z-50 max-w-md w-full space-y-3">
          {notifications.map((notification) => (
            <div 
              key={notification.id}
              className={`p-4 rounded-lg shadow-lg transform transition-all duration-300 ${
                notification.type === 'warning' 
                  ? 'bg-orange-100 border-l-4 border-orange-500 text-orange-700' 
                  : notification.type === 'error'
                  ? 'bg-red-100 border-l-4 border-red-500 text-red-700'
                  : notification.type === 'suggestion'
                  ? 'bg-green-100 border-l-4 border-green-500 text-green-700'
                  : 'bg-blue-100 border-l-4 border-blue-500 text-blue-700'
              }`}
            >
              <div className="flex justify-between items-start">
                <div className="flex-1">
                  <p className="font-medium">{notification.message}</p>
                  <p className="text-xs mt-1 opacity-75">
                    {new Date(notification.timestamp).toLocaleTimeString()}
                  </p>
                </div>
                <button 
                  onClick={() => setNotifications(notifications.filter(n => n.id !== notification.id))}
                  className="text-gray-500 hover:text-gray-700"
                >
                  &times;
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Header */}
        <header className="bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-lg">
          <div className="container mx-auto px-4 py-5 flex justify-between items-center">
            <div className="flex items-center space-x-3">
              <div className="bg-white p-2 rounded-lg">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 text-indigo-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <div>
                <h1 className="text-2xl font-bold">Smart Budget Analyzer</h1>
                <div className="flex items-center space-x-2 text-sm">
                  <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-400' : 'bg-red-400'}`}></div>
                  <span>{isConnected ? 'Connected to ML backend' : 'Connecting...'}</span>
                </div>
              </div>
            </div>
            
            <div className="flex items-center space-x-4">
              <button 
                onClick={handleSignOut}
                className="bg-white/20 hover:bg-white/30 px-4 py-2 rounded-md transition-colors flex items-center"
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                </svg>
                Sign Out
              </button>
              <div className="flex items-center space-x-2">
                <div className="bg-gray-200 border-2 border-dashed rounded-xl w-10 h-10" />
                <span>{user?.displayName || 'User'}</span>
              </div>
            </div>
          </div>
        </header>

        {/* Navigation Tabs */}
        <nav className="bg-white shadow-sm">
          <div className="container mx-auto px-4">
            <div className="flex space-x-8">
              {['dashboard', 'expenses', 'analysis'].map((tab) => (
                <button
                  key={tab}
                  className={`py-4 px-1 font-medium text-sm uppercase tracking-wider border-b-2 transition-colors ${
                    activeTab === tab
                      ? 'border-indigo-500 text-indigo-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  }`}
                  onClick={() => {
                    setActiveTab(tab);
                    if (tab === 'expenses') fetchExpenses();
                  }}
                >
                  {tab.charAt(0).toUpperCase() + tab.slice(1)}
                </button>
              ))}
            </div>
          </div>
        </nav>

        {/* Main Content */}
        <main className="container mx-auto px-4 py-8">
          {error && (
            <div className="bg-red-100 border-l-4 border-red-500 text-red-700 p-4 mb-6 rounded">
              <p className="font-bold">Error</p>
              <p>{error}</p>
            </div>
          )}

          {/* Dashboard View */}
          {activeTab === 'dashboard' && (
            <div className="space-y-8">
              {/* Budget Overview */}
              <div className="bg-white rounded-xl shadow-md p-6">
                <div className="flex justify-between items-center mb-6">
                  <h2 className="text-xl font-bold text-gray-800">Budget Overview</h2>
                  
                  {isEditingBudget ? (
                    <div className="flex items-center space-x-2">
                      <input
                        type="number"
                        value={tempBudget}
                        onChange={(e) => setTempBudget(Number(e.target.value))}
                        className="w-32 p-2 border border-gray-300 rounded-md text-right"
                        min="1"
                      />
                      <button
                        onClick={handleSetBudget}
                        className="bg-green-600 text-white px-3 py-2 rounded-md hover:bg-green-700 transition-colors"
                      >
                        Save
                      </button>
                      <button
                        onClick={() => setIsEditingBudget(false)}
                        className="bg-gray-200 text-gray-700 px-3 py-2 rounded-md hover:bg-gray-300 transition-colors"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center space-x-3">
                      <div className="text-2xl font-bold">{formatCurrency(budget)}</div>
                      <button
                        onClick={() => {
                          setTempBudget(budget);
                          setIsEditingBudget(true);
                        }}
                        className="text-indigo-600 hover:text-indigo-800"
                        title="Edit budget"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                        </svg>
                      </button>
                    </div>
                  )}
                </div>
                
                {loading.dashboard ? (
                  <div className="flex justify-center items-center h-32">
                    <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-indigo-600"></div>
                  </div>
                ) : (
                  <>
                    <div className="mb-4">
                      <div className="flex justify-between text-sm text-gray-600 mb-1">
                        <span>Used: {formatCurrency(usedBudget)}</span>
                        <span>Available: {formatCurrency(budget - usedBudget)}</span>
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-3">
                        <div 
                          className="bg-gradient-to-r from-green-400 to-indigo-600 h-3 rounded-full transition-all duration-500 ease-out"
                          style={{ width: `${budgetPercentage}%` }}
                        ></div>
                      </div>
                    </div>
                    
                    <div className="bg-indigo-50 p-4 rounded-lg">
                      <div className="flex items-center">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-indigo-600 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        <span className="font-medium">ML Prediction:</span>
                        <span className="ml-2">
                          {daysLeft > 0 
                            ? `At your current pace, you'll hit your ${formatCurrency(budget)} budget in ${daysLeft} days.`
                            : 'Upload expense data to get budget predictions.'}
                        </span>
                      </div>
                    </div>
                  </>
                )}
              </div>
              
              {/* Allocation Plan */}
              <div className="bg-white rounded-xl shadow-md p-6">
                <div className="flex justify-between items-center mb-6">
                  <h2 className="text-xl font-bold text-gray-800">Smart Allocation Plan</h2>
                  <button 
                    onClick={fetchAllocationData}
                    className="text-indigo-600 hover:text-indigo-800 flex items-center"
                    disabled={loading.allocation}
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                    </svg>
                    Refresh
                  </button>
                </div>
                
                {loading.allocation ? (
                  <div className="flex justify-center items-center h-48">
                    <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-indigo-600"></div>
                  </div>
                ) : Object.keys(allocationPlan).length === 0 ? (
                  <div className="text-center py-10 text-gray-500">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-12 w-12 mx-auto text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                    <p className="mt-4">Upload expense data to generate allocation plan</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
                    {Object.entries(allocationPlan).map(([category, values]) => (
                      <div key={category} className="border rounded-lg p-4 hover:shadow-md transition-shadow">
                        <h3 className="font-medium text-gray-700 capitalize">{category}</h3>
                        <div className="mt-4 space-y-3">
                          <div>
                            <div className="text-xs text-gray-500">Current</div>
                            <div className="font-semibold">{formatCurrency(values.current)}</div>
                          </div>
                          <div>
                            <div className="text-xs text-gray-500">Suggested</div>
                            <div className={`font-semibold ${
                              values.suggested < values.current ? 'text-red-500' : 'text-green-500'
                            }`}>
                              {formatCurrency(values.suggested)}
                            </div>
                          </div>
                        </div>
                        
                        <div className="mt-4 pt-3 border-t">
                          <div className="flex items-center">
                            {values.suggested < values.current ? (
                              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-red-500 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 17h8m0 0V9m0 8l-8-8-4 4-6-6" />
                              </svg>
                            ) : (
                              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-green-500 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
                              </svg>
                            )}
                            <span className="text-xs">
                              {values.suggested < values.current 
                                ? `Reduce by ${formatCurrency(values.current - values.suggested)}` 
                                : 'Within budget'}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              
              {/* Anomaly Detection */}
              <div className="bg-white rounded-xl shadow-md p-6">
                <div className="flex justify-between items-center mb-6">
                  <h2 className="text-xl font-bold text-gray-800">Anomaly Detection</h2>
                  <div className="text-sm font-medium text-orange-600 flex items-center">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                    </svg>
                    {anomalies.length} unusual expenses detected
                  </div>
                </div>
                
                {anomalies.length === 0 ? (
                  <div className="text-center py-10 text-gray-500">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-12 w-12 mx-auto text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <p className="mt-4">No anomalies detected in your expenses</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {anomalies.map(anomaly => (
                      <div key={anomaly.id} className="border-l-4 border-orange-500 bg-orange-50 p-4 rounded-r-lg">
                        <div className="flex justify-between">
                          <div>
                            <h3 className="font-medium">{anomaly.description}</h3>
                            <div className="text-sm text-gray-600 mt-1">{anomaly.date} • {anomaly.category}</div>
                          </div>
                          <div className="text-xl font-bold text-orange-600">{formatCurrency(anomaly.amount)}</div>
                        </div>
                        <div className="mt-3 text-sm">
                          <span className="font-medium">ML Insight:</span> This expense is significantly higher than your average spending in {anomaly.category.toLowerCase()} category.
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
          
          {/* Expenses View */}
          {activeTab === 'expenses' && (
            <div className="bg-white rounded-xl shadow-md overflow-hidden">
              <div className="p-6 border-b">
                <div className="flex justify-between items-center">
                  <h2 className="text-xl font-bold text-gray-800">Expense Tracking</h2>
                  <label className={`bg-indigo-600 text-white px-4 py-2 rounded-lg cursor-pointer hover:bg-indigo-700 transition-colors ${loading.upload ? 'opacity-50 cursor-not-allowed' : ''}`}>
                    <span>{loading.upload ? 'Uploading...' : 'Upload CSV'}</span>
                    <input 
                      type="file" 
                      className="hidden" 
                      accept=".csv"
                      onChange={handleFileUpload}
                      disabled={loading.upload}
                    />
                  </label>
                </div>
              </div>

              {/* Add Expense Section */}
              <div className="bg-gray-50 p-6 border-b">
                <h3 className="text-lg font-semibold mb-4">Add New Expense</h3>
                <form onSubmit={handleAddExpense}>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
                      <select
                        name="new_category"
                        className="w-full p-2 border border-gray-300 rounded-md"
                      >
                        <option value="">Select Category</option>
                        <option value="Food">Food</option>
                        <option value="Travel">Travel</option>
                        <option value="Entertainment">Entertainment</option>
                        <option value="Bills">Bills</option>
                        <option value="Shopping">Shopping</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Description *</label>
                      <input
                        type="text"
                        name="new_description"
                        className="w-full p-2 border border-gray-300 rounded-md"
                        placeholder="Expense description"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Amount (₹) *</label>
                      <input
                        type="number"
                        name="new_amount"
                        step="0.01"
                        min="0"
                        className="w-full p-2 border border-gray-300 rounded-md"
                        placeholder="Amount"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Date *</label>
                      <input
                        type="date"
                        name="new_date"
                        className="w-full p-2 border border-gray-300 rounded-md"
                        defaultValue={new Date().toISOString().split('T')[0]}
                        required
                      />
                    </div>
                  </div>
                  <div className="flex justify-end mt-4">
                    <button
                      type="submit"
                      disabled={loading.expenses}
                      className="bg-green-600 text-white px-4 py-2 rounded-md hover:bg-green-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                    >
                      {loading.expenses ? (
                        <>
                          <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                          Adding...
                        </>
                      ) : (
                        'Add Expense'
                      )}
                    </button>
                  </div>
                </form>
              </div>
              
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Description</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Category</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Date</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {loading.expenses ? (
                      <tr>
                        <td colSpan="4" className="px-6 py-4 text-center">
                          <div className="flex justify-center items-center">
                            <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-indigo-600"></div>
                          </div>
                        </td>
                    </tr>
                    ) : expenses.length === 0 ? (
                      <tr>
                        <td colSpan="4" className="px-6 py-4 text-center text-gray-500">
                          No expenses found. Upload a CSV file or add a new expense.
                        </td>
                      </tr>
                    ) : (
                      expenses.map(expense => (
                        <tr key={expense.id} className="hover:bg-gray-50">
                          <td className="px-6 py-4 whitespace-nowrap">
                            <div className="flex items-center">
                              <div className="bg-gray-200 border-2 border-dashed rounded-xl w-8 h-8 mr-3" />
                              <div className="text-sm font-medium text-gray-900">{expense.description}</div>
                            </div>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-blue-100 text-blue-800 capitalize">
                              {expense.category}
                            </span>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{expense.date}</td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                            {formatCurrency(expense.amount)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          
          {/* Analysis View */}
          {activeTab === 'analysis' && (
            <div className="space-y-8">
              {/* Spending Patterns Analysis Section */}
              <div className="bg-white rounded-xl shadow-md p-6">
                <h2 className="text-xl font-bold text-gray-800 mb-6">Spending Patterns Analysis</h2>
                
                <div className="bg-blue-50 p-4 rounded-lg mb-6">
                  <div className="flex items-start">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-blue-600 mt-0.5 mr-2 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <p className="text-sm text-blue-700">
                      Get detailed insights into your spending patterns based on your current filtered expenses.
                      The analysis will use your expense data with columns: date, amount, and category.
                    </p>
                  </div>
                </div>
                
                <div className="flex flex-col items-center justify-center p-8 border-2 border-dashed border-gray-300 rounded-lg">
                  {loading.spendingAnalysis ? (
                    <div className="text-center">
                      <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600 mx-auto"></div>
                      <p className="mt-4 text-gray-600">Analyzing your spending patterns...</p>
                    </div>
                  ) : spendingInsights ? (
                    <div className="text-center">
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-12 w-12 text-green-500 mx-auto" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      <p className="mt-4 text-gray-700">Analysis complete! Scroll down to view insights.</p>
                      <button 
                        onClick={handleGetSpendingInsights}
                        className="mt-4 bg-indigo-600 text-white px-4 py-2 rounded-md hover:bg-indigo-700 transition-colors"
                      >
                        Refresh Analysis
                      </button>
                    </div>
                  ) : (
                    <>
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-12 w-12 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                      </svg>
                      <p className="mt-4 text-gray-600">Get insights from your expense data</p>
                      <button 
                        onClick={handleGetSpendingInsights}
                        className="mt-4 bg-indigo-600 text-white px-4 py-2 rounded-md hover:bg-indigo-700 transition-colors"
                      >
                        Analyze Spending Patterns
                      </button>
                    </>
                  )}
                </div>
                
                {renderSpendingInsights()}
              </div>
            </div>
          )}
        </main>
      </div>
    );
  };

  // Show loading while checking auth state
  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
      </div>
    );
  }

  // Render auth page if not authenticated, otherwise render app content
  return user ? renderAppContent() : renderAuthPage();
}

export default App;