import React, { useContext, useEffect, useRef, useState } from 'react'
import './ChatBox.css'
import assets from '../../assets/assets'
import { AppContext } from '../../context/AppContext';
import { toast } from 'react-toastify';
import upload from '../../lib/upload';
import { api } from '../../lib/api';
import { getSocket, isSocketConnected } from '../../lib/socket';

// Combine two newest-first message lists, dropping duplicates by id.
const mergeMessages = (a, b) => {
  const byId = new Map();
  for (const m of [...a, ...b]) byId.set(m.id, m);
  return [...byId.values()].sort(
    (x, y) => new Date(y.createdAt) - new Date(x.createdAt) || (y.id > x.id ? 1 : -1)
  );
};

const ChatBox = () => {

  const { userData, messagesId, chatUser, messages, setMessages, chatVisible, setChatVisible } = useContext(AppContext);
  const [input, setInput] = useState("");
  const [pendingImage, setPendingImage] = useState(null);
  const [sending, setSending] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const scrollEnd = useRef();
  const newestIdRef = useRef(null);
  // The conversation currently open, so a slow response for a conversation the
  // user has already left is ignored.
  const openIdRef = useRef(messagesId);
  openIdRef.current = messagesId;

  // Messages are loaded a page at a time and kept newest first.
  const PAGE_SIZE = 30;

  // Fetch the newest page and merge it into what's loaded (keeps any older
  // pages the user already loaded). `silent` is for background polling: don't
  // toast on every failed poll.
  const fetchMessages = async (silent = false) => {
    const id = messagesId;
    if (!id) return;
    try {
      const res = await api.get(`/messages/${id}?limit=${PAGE_SIZE}`);
      if (openIdRef.current !== id) return;
      setMessages((prev) => mergeMessages(res.messages, prev));
    } catch (error) {
      if (!silent) toast.error(error.message);
    }
  };

  // "Load earlier messages": the page before the oldest loaded message.
  const loadOlder = async () => {
    const id = messagesId;
    const oldest = messages[messages.length - 1];
    if (!id || !oldest || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const res = await api.get(`/messages/${id}?limit=${PAGE_SIZE}&before=${oldest.id}`);
      if (openIdRef.current !== id) return;
      setMessages((prev) => mergeMessages(prev, res.messages));
      setHasMore(res.hasMore);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoadingOlder(false);
    }
  };

  const sendMessage = async () => {
    if (sending || !messagesId) return;
    const text = input.trim();
    // Nothing to send unless there's text and/or a chosen image.
    if (!text && !pendingImage) return;
    setSending(true);
    try {
      // Upload and send the selected image only now (on send), not on selection.
      if (pendingImage) {
        const fileUrl = await upload(pendingImage);
        if (fileUrl) await api.post(`/messages/${messagesId}`, { image: fileUrl });
        setPendingImage(null);
      }
      if (text) {
        await api.post(`/messages/${messagesId}`, { text });
        setInput("");
      }
      await fetchMessages();
    } catch (error) {
      toast.error(error.message)
    } finally {
      setSending(false);
    }
  }

  const convertTimestamp = (timestamp) => {
    const date = new Date(timestamp);
    let hour = date.getHours();
    const minute = String(date.getMinutes()).padStart(2, "0");
    const suffix = hour >= 12 ? "PM" : "AM";
    hour = hour % 12 || 12;
    return `${hour}:${minute} ${suffix}`;
  }

  // Just stage the chosen image for preview; it's uploaded/sent on "send".
  const onSelectImage = (e) => {
    const file = e.target.files[0];
    if (file) setPendingImage(file);
    e.target.value = "";
  }

  // Scroll to the bottom only when a newer message arrives — not when older
  // pages are added at the top.
  useEffect(() => {
    const newestId = messages[0]?.id || null;
    if (newestId !== newestIdRef.current) {
      newestIdRef.current = newestId;
      scrollEnd.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages])

  // Load messages when the conversation changes, and refresh on real-time pings.
  useEffect(() => {
    if (!messagesId) return;
    setMessages([]);
    setHasMore(false);
    // First page: replace whatever was shown, and learn if there are older ones.
    api.get(`/messages/${messagesId}?limit=${PAGE_SIZE}`)
      .then((res) => {
        if (openIdRef.current !== messagesId) return;
        setMessages(res.messages);
        setHasMore(res.hasMore);
      })
      .catch((error) => toast.error(error.message));

    const socket = getSocket();
    const onNew = (payload) => {
      if (payload.messageId === messagesId) fetchMessages();
    };
    if (socket) socket.on("message:new", onNew);

    // Without a live socket (e.g. the API runs on Vercel Functions, which
    // can't hold WebSockets), poll so incoming messages still show up.
    const poll = setInterval(() => {
      if (!isSocketConnected()) fetchMessages(true);
    }, 3000);

    return () => {
      const s = getSocket();
      if (s) s.off("message:new", onNew);
      clearInterval(poll);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messagesId]);

  return chatUser ? (
    <div className={`chat-box ${chatVisible ? "" : "hidden"}`}>
      <div className="chat-user">
        <img src={chatUser ? chatUser.userData.avatar : assets.profile_img} alt="" />
        <p>{chatUser ? chatUser.userData.name : "Richard Sanford"} {Date.now() - chatUser.userData.lastSeen <= 70000 ? <img className='dot' src={assets.green_dot} alt='' /> : null}</p>
        <img onClick={()=>setChatVisible(false)} className='arrow' src={assets.arrow_icon} alt="" />
        <img className='help' src={assets.help_icon} alt="" />
      </div>
      <div className="chat-msg">
        <div ref={scrollEnd}></div>
        {
          messages.map((msg) => {
            return (
              <div key={msg.id} className={msg.sId === userData.id ? "s-msg" : "r-msg"}>
                {msg["image"]
                  ? <img className='msg-img' src={msg["image"]} alt="" />
                  : <p className="msg">{msg["text"]}</p>
                }
                <div>
                  <img src={msg.sId === userData.id ? userData.avatar : chatUser.userData.avatar} alt="" />
                  <p>{convertTimestamp(msg.createdAt)}</p>
                </div>
              </div>
            )
          })
        }
        {/* Last in the DOM = top of the list (the list is column-reverse). */}
        {hasMore &&
          <button type="button" className="load-older" disabled={loadingOlder} onClick={loadOlder}>
            {loadingOlder ? "Loading..." : "Load earlier messages"}
          </button>}
      </div>
      {pendingImage &&
        <div className="chat-preview">
          <img className="chat-preview-img" src={URL.createObjectURL(pendingImage)} alt="" />
          <button type="button" className="chat-preview-clear" title="Remove image" onClick={() => setPendingImage(null)}>×</button>
        </div>}
      <div className="chat-input">
        <input onKeyDown={(e) => e.key === "Enter" ? sendMessage() : null} onChange={(e) => setInput(e.target.value)} value={input} type="text" placeholder='Send a message' />
        <input onChange={onSelectImage} type="file" id='image' accept="image/png, image/jpeg" hidden />
        <label htmlFor="image">
          <img src={assets.gallery_icon} alt="" />
        </label>
        <img className={sending ? "send-disabled" : ""} onClick={sendMessage} src={assets.send_button} alt="" />
      </div>
    </div>
  ) : <div className={`chat-welcome ${chatVisible ? "" : "hidden"}`}>
    <img src={assets.logo_icon} alt=''/>
    <h2 className='chat-welcome-brand'>Chirp</h2>
    <p>Chat anytime, anywhere</p>
  </div>
}

export default ChatBox
