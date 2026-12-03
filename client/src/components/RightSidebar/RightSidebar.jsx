import React, { useContext, useEffect, useState } from 'react'
import './RightSidebar.css'
import assets from '../../assets/assets'
import { logout } from '../../lib/auth'
import { api } from '../../lib/api'
import { AppContext } from '../../context/AppContext'

const RightSidebar = () => {

  const { chatUser, messages, messagesId } = useContext(AppContext);
  const [msgImages, setMsgImages] = useState([]);
  const newestId = messages[0]?.id;

  // Every image in the conversation — fetched from the server, because only
  // the latest page of messages is loaded in the chat. Refreshed when the
  // conversation changes or a new message arrives.
  useEffect(() => {
    if (!messagesId) {
      setMsgImages([]);
      return;
    }
    let cancelled = false;
    api.get(`/messages/${messagesId}/media`)
      .then((res) => { if (!cancelled) setMsgImages(res.images); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [messagesId, newestId]);

  return chatUser  ? (
    <div className='rs'>
      <div className='rs-profile'>
        <img src={chatUser.userData.avatar} alt="" />
        <h3>{Date.now() - chatUser.userData.lastSeen <= 70000 ?<img className='dot' src={assets.green_dot} alt=''/>:null}{chatUser.userData.name}</h3>
        <p>{chatUser.userData.bio}</p>
      </div>
      <hr />
      <div className="rs-media">
        <p>Media</p>
        <div>
          {msgImages.map((url,index)=>(<img onClick={()=>window.open(url)} key={index} src={url} alt="" />))}
        </div>
      </div>
      <button onClick={()=>logout()}>Logout</button>
    </div>
  ) : <div className='rs'>
    <button onClick={()=>logout()}>Logout</button>
  </div>
}

export default RightSidebar
