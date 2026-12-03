import React, { useContext, useEffect } from 'react'
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import Login from './pages/Login/Login';
import { Route, Routes } from 'react-router-dom';
import Chat from './pages/Chat/Chat';
import ProfileUpdate from './pages/ProfileUpdate/ProfileUpdate';
import Terms from './pages/Legal/Terms';
import Privacy from './pages/Legal/Privacy';
import { AppContext } from './context/AppContext';

const App = () => {

  const { loadUserData, setChatUser, setMessagesId } = useContext(AppContext);

  useEffect(() => {
    // Restore the session from the HttpOnly cookie: /users/me succeeds only
    // when signed in. The legal pages stay put; elsewhere loadUserData()
    // routes to /chat or /profile, or back to login when there's no session.
    setChatUser(null);
    setMessagesId(null);
    if (!['/terms', '/privacy'].includes(window.location.pathname)) loadUserData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <ToastContainer />
      <Routes>
        <Route path='/chat' element={<Chat />} />
        <Route path='/' element={<Login />} />
        <Route path='/profile' element={<ProfileUpdate />} />
        <Route path='/terms' element={<Terms />} />
        <Route path='/privacy' element={<Privacy />} />
      </Routes>
    </>
  )
}

export default App
