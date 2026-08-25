import { useEffect, useMemo, useState } from 'react';
import { io } from 'socket.io-client';
import './App.css';

const connection = io('http://localhost:3000');

const getTimeStamp = () =>
  new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

function App() {
  const [socketId, setSocketId] = useState(null);
  const [selectedType, setSelectedType] = useState('global');
  const [selectedPrivateId, setSelectedPrivateId] = useState('');
  const [selectedRoomId, setSelectedRoomId] = useState('');
  const [privateTargetId, setPrivateTargetId] = useState('');
  const [joinRoomInput, setJoinRoomInput] = useState('');
  const [draft, setDraft] = useState('');
  const [privateThreads, setPrivateThreads] = useState({});
  const [groupThreads, setGroupThreads] = useState({});
  const [globalMessages, setGlobalMessages] = useState([]);

  useEffect(() => {
    const handleConnectSuccess = (id) => {
      setSocketId(id);
    };

    const handleIncomingMessage = (payload) => {
      const message = typeof payload === 'string'
        ? { type: 'global', senderId: 'unknown', text: payload }
        : payload;

      const time = getTimeStamp();

      if (message.type === 'private') {
        const contactId = message.senderId || 'unknown-user';
        const incomingMessage = {
          id: `${contactId}-${Date.now()}-${Math.random()}`,
          sender: 'them',
          text: message.text,
          time,
        };

        setPrivateThreads((prev) => ({
          ...prev,
          [contactId]: [...(prev[contactId] || []), incomingMessage],
        }));

        setSelectedType('private');
        setSelectedPrivateId(contactId);
        setPrivateTargetId(contactId);
        return;
      }

      if (message.type === 'group') {
        const roomName = message.room || 'general';
        const incomingMessage = {
          id: `${roomName}-${Date.now()}-${Math.random()}`,
          sender: 'them',
          text: message.text,
          time,
        };

        setGroupThreads((prev) => ({
          ...prev,
          [roomName]: [...(prev[roomName] || []), incomingMessage],
        }));

        setSelectedType('group');
        setSelectedRoomId(roomName);
        return;
      }

      setGlobalMessages((prev) => [
        ...prev,
        {
          id: `global-${Date.now()}-${Math.random()}`,
          sender: 'them',
          text: message.text,
          time,
        },
      ]);
      setSelectedType('global');
    };

    const handleJoinNotice = (memberId, roomName) => {
      if (!roomName) {
        return;
      }

      const notice = {
        id: `join-${memberId}-${Date.now()}-${Math.random()}`,
        sender: 'system',
        text: `User ${memberId} joined the group chat.`,
        time: getTimeStamp(),
      };

      setGroupThreads((prev) => ({
        ...prev,
        [roomName]: [...(prev[roomName] || []), notice],
      }));
    };

    const handleLeaveNotice = (memberId, roomName) => {
      const member = typeof memberId === 'string'
        ? memberId
        : memberId?.id || memberId?.socketId || 'unknown';
      const room = typeof roomName === 'string'
        ? roomName
        : roomName?.room || 'unknown';

      if (!room) {
        return;
      }

      const notice = {
        id: `leave-${member}-${Date.now()}-${Math.random()}`,
        sender: 'system',
        text: `User ${member} left the group chat.`,
        time: getTimeStamp(),
      };

      setGroupThreads((prev) => ({
        ...prev,
        [room]: [...(prev[room] || []), notice],
      }));
    };

    connection.on('connectSuccess', handleConnectSuccess);
    connection.on('receiveMsg', handleIncomingMessage);
    connection.on('newMember', handleJoinNotice);
    connection.on('memberLeft', handleLeaveNotice);

    return () => {
      connection.off('connectSuccess', handleConnectSuccess);
      connection.off('receiveMsg', handleIncomingMessage);
      connection.off('newMember', handleJoinNotice);
      connection.off('memberLeft', handleLeaveNotice);
    };
  }, []);

  const privateContacts = useMemo(() => Object.keys(privateThreads), [privateThreads]);
  const groupRooms = useMemo(() => Object.keys(groupThreads), [groupThreads]);

  const currentMessages = useMemo(() => {
    if (selectedType === 'private') {
      return privateThreads[selectedPrivateId] || [];
    }

    if (selectedType === 'group') {
      return groupThreads[selectedRoomId] || [];
    }

    return globalMessages;
  }, [globalMessages, groupThreads, privateThreads, selectedPrivateId, selectedRoomId, selectedType]);

  const activeConversation = useMemo(() => {
    if (selectedType === 'private') {
      return selectedPrivateId ? { title: selectedPrivateId, subtitle: 'Private chat' } : { title: 'Private chat', subtitle: 'Waiting for a message' };
    }

    if (selectedType === 'group') {
      return selectedRoomId ? { title: selectedRoomId, subtitle: 'Group room' } : { title: 'Group chat', subtitle: 'Join a room' };
    }

    return { title: 'Global Chat', subtitle: 'World-wide channel' };
  }, [selectedPrivateId, selectedRoomId, selectedType]);

  const joinRoom = () => {
    const roomName = joinRoomInput.trim();

    if (!roomName) {
      return;
    }

    connection.emit('joinRoom', roomName);

    setGroupThreads((prev) => ({
      ...prev,
      [roomName]: prev[roomName] || [],
    }));

    setSelectedType('group');
    setSelectedRoomId(roomName);
    setJoinRoomInput('');
  };

  const leaveRoom = (roomName) => {
    const targetRoom = roomName || selectedRoomId;

    if (!targetRoom) {
      return;
    }

    connection.emit('leaveRoom', targetRoom);

    setGroupThreads((prev) => {
      const next = { ...prev };
      delete next[targetRoom];
      return next;
    });

    if (selectedType === 'group' && selectedRoomId === targetRoom) {
      setSelectedType('global');
      setSelectedRoomId('');
    }
  };

  const startPrivateChat = () => {
    const targetId = privateTargetId.trim();

    if (!targetId) {
      return;
    }

    setSelectedType('private');
    setSelectedPrivateId(targetId);
    setPrivateTargetId(targetId);
  };

  const handleSend = (event) => {
    event.preventDefault();
    const text = draft.trim();

    if (!text) {
      return;
    }

    const timestamp = getTimeStamp();

    if (selectedType === 'private') {
      const targetId = privateTargetId.trim() || selectedPrivateId;

      if (!targetId) {
        return;
      }

      connection.emit('privateMsg', text, targetId);

      setPrivateThreads((prev) => ({
        ...prev,
        [targetId]: [...(prev[targetId] || []), { id: `self-${Date.now()}`, sender: 'me', text, time: timestamp }],
      }));

      setSelectedPrivateId(targetId);
      setPrivateTargetId(targetId);
    } else if (selectedType === 'group') {
      const roomName = selectedRoomId || joinRoomInput.trim();

      if (!roomName) {
        return;
      }

      connection.emit('msgSent', text, roomName);

      setGroupThreads((prev) => ({
        ...prev,
        [roomName]: [...(prev[roomName] || []), { id: `self-${Date.now()}`, sender: 'me', text, time: timestamp }],
      }));

      setSelectedRoomId(roomName);
    } else {
      connection.emit('msgSent', text, '');

      setGlobalMessages((prev) => [
        ...prev,
        { id: `global-self-${Date.now()}`, sender: 'me', text, time: timestamp },
      ]);
    }

    setDraft('');
  };

  return (
    <div className="chat-app-shell">
      <aside className="chat-sidebar">
        <div className="brand-block">
          <div className="brand-mark">C</div>
          <div>
            <span className="eyebrow">Workspace</span>
            <h1>Chat Hub</h1>
          </div>
        </div>

        <div className="connection-pill">
          <span className="status-dot" aria-hidden="true" />
          <span>
            {socketId ? `Your ID: ${socketId}` : 'Connecting...'}
          </span>
        </div>

        <section className="sidebar-section">
          <div className="section-title-row">
            <span className="section-title">Private</span>
            <span className="section-badge">{privateContacts.length}</span>
          </div>

          <div className="conversation-list">
            {privateContacts.length ? (
              privateContacts.map((contactId) => (
                <button
                  key={contactId}
                  type="button"
                  className={`conversation-card ${selectedType === 'private' && selectedPrivateId === contactId ? 'is-active' : ''}`}
                  onClick={() => {
                    setSelectedType('private');
                    setSelectedPrivateId(contactId);
                    setPrivateTargetId(contactId);
                  }}
                >
                  <span className="avatar avatar-private">{contactId.replace(/[^a-zA-Z]/g, '').slice(0, 2).toUpperCase() || 'U'}</span>
                  <span className="conversation-copy">
                    <span className="conversation-name">{contactId}</span>
                    <span className="conversation-meta">Direct message</span>
                  </span>
                </button>
              ))
            ) : (
              <div className="empty-state">No private chats yet</div>
            )}
          </div>
        </section>

        <section className="sidebar-section">
          <div className="section-title-row">
            <span className="section-title">Group chats</span>
            <span className="section-badge">{groupRooms.length}</span>
          </div>

          <div className="conversation-list">
            {groupRooms.length ? (
              groupRooms.map((roomId) => (
               <div key={roomId} className="group-room-row">
                 <button
                   type="button"
                   className={`conversation-card ${selectedType === 'group' && selectedRoomId === roomId ? 'is-active' : ''}`}
                   onClick={() => {
                     setSelectedType('group');
                     setSelectedRoomId(roomId);
                   }}
                 >
                   <span className="avatar avatar-group">#</span>
                   <span className="conversation-copy">
                     <span className="conversation-name">{roomId}</span>
                     <span className="conversation-meta">Room</span>
                   </span>
                 </button>
                 <button
                   type="button"
                   className="leave-room-btn"
                   onClick={() => leaveRoom(roomId)}
                   aria-label={`Leave ${roomId}`}
                 >
                   Leave
                 </button>
               </div>
             ))
            ) : (
             <div className="empty-state">No rooms joined yet</div>
            )}
          </div>
        </section>

        <section className="sidebar-section">
          <div className="section-title-row">
            <span className="section-title">Global</span>
          </div>

          <button
            type="button"
            className={`conversation-card global-card ${selectedType === 'global' ? 'is-active' : ''}`}
            onClick={() => setSelectedType('global')}
          >
            <span className="avatar avatar-global">G</span>
            <span className="conversation-copy">
              <span className="conversation-name">Global Chat</span>
              <span className="conversation-meta">Public room</span>
            </span>
          </button>
        </section>
      </aside>

      <main className="chat-panel">
        <header className="chat-header">
          <div>
            <span className="header-kicker">{selectedType === 'private' ? 'Private chat' : selectedType === 'group' ? 'Group room' : 'Community channel'}</span>
            <h2>{activeConversation.title}</h2>
          </div>
          <div className="header-status">
            <span className="tiny-dot" aria-hidden="true" />
            <span>{activeConversation.subtitle}</span>
          </div>
        </header>

        <div className="quick-actions">
          <label className="mini-field">
            <span>Private target ID</span>
            <div className="field-row split">
              <input
                type="text"
                value={privateTargetId}
                onChange={(event) => setPrivateTargetId(event.target.value)}
                placeholder="Enter a client socket ID"
              />
              <button type="button" className="secondary-action" onClick={startPrivateChat}>Message user</button>
            </div>
          </label>

          <label className="mini-field">
            <span>Join room</span>
            <div className="field-row split">
              <input
                type="text"
                value={joinRoomInput}
                onChange={(event) => setJoinRoomInput(event.target.value)}
                placeholder="Room name"
              />
              <button type="button" className="secondary-action" onClick={joinRoom}>Join</button>
            </div>
          </label>
        </div>

        <div className="message-stream" aria-live="polite">
          {currentMessages.length ? (
            currentMessages.map((message) => (
              <div key={message.id} className={`message-row ${message.sender === 'me' ? 'is-me' : 'is-them'}`}>
                <div className="message-bubble">
                  <span className="message-time">{message.time}</span>
                  <p>{message.text}</p>
                </div>
              </div>
            ))
          ) : (
            <div className="panel-placeholder">
              {selectedType === 'private'
                ? 'No direct messages yet. Enter a client ID above to start a private conversation.'
                : selectedType === 'group'
                  ? 'This room is empty. Send the first message or join another room.'
                  : 'The global chat is waiting for its first update.'}
            </div>
          )}
        </div>

        <form className="composer" onSubmit={handleSend}>
          <input
            type="text"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder={selectedType === 'private' ? 'Write a private message' : selectedType === 'group' ? 'Write a room message' : 'Write a message to everyone'}
            aria-label="Type a message"
          />
          <button type="submit">Send</button>
        </form>
      </main>
    </div>
  );
}

export default App;
