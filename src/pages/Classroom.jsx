import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { JitsiMeeting } from '@jitsi/react-sdk';
import { useAuth } from '../context/AuthContext.jsx';
import { apiFetch } from '../lib/api.js';
import './Classroom.css';

export default function Classroom() {
  const [params] = useSearchParams();
  const classId = params.get('classId');
  const { user } = useAuth();
  const [isInstructor, setIsInstructor] = useState(false);
  const [classTitle, setClassTitle] = useState('SkillLive Classroom');
  const [error, setError] = useState('');
  const [hasJoined, setHasJoined] = useState(false);

  useEffect(() => {
    if (!classId) return undefined;
    let active = true;
    apiFetch('/classes/' + classId)
      .then((data) => {
        if (active) {
          setIsInstructor(Boolean(data.class.is_host));
          setClassTitle(data.class.title);
        }
      })
      .catch((requestError) => {
        if (active) setError(requestError.message);
      });
    return () => { active = false; };
  }, [classId]);

  const roomName = classId ? 'SkillLive-Class-' + classId : 'SkillLive-Hackathon-Demo-123';
  const displayName = user?.displayName || user?.username || 'SkillLive learner';
  const handleLeave = () => {
    if (window.confirm('Are you sure you want to exit the live class?')) {
      window.location.href = '/my-classes';
    }
  };

  if (!hasJoined) {
    return (
      <div className="classroom-container classroom-join">
        <div className="join-screen">
          <h1>Join Live Class</h1>
          <p>{classTitle}</p>
          <p className="camera-hint">Allow camera and microphone access when your browser asks. You can also turn them on from the meeting toolbar.</p>
          {error && <p role="alert" className="classroom-error">{error}</p>}
          <button onClick={() => setHasJoined(true)} className="btn-primary">
            Join as {isInstructor ? 'Host' : 'Student'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="classroom-container">
      <header className="class-header">
        <div className="logo">SkillLive</div>
        <div className="class-header-actions">
          <div className={isInstructor ? 'class-user is-host' : 'class-user'}>
            {isInstructor ? 'Host: ' : ''}{displayName}
          </div>
          <button onClick={handleLeave} className="leave-btn">Leave Class</button>
        </div>
      </header>
      <main className="class-main">
        <div className="video-wrapper">
          <JitsiMeeting
            domain="meet.jit.si"
            roomName={roomName}
            configOverwrite={{
              startWithAudioMuted: true,
              startWithVideoMuted: false,
              disableModeratorIndicator: true,
              enableEmailInStats: false,
              requireDisplayName: false,
              disableAudioLevels: true,
              hideConferenceSubject: true,
              prejoinConfig: { enabled: true, hideDisplayName: true },
              toolbarButtons: ['camera', 'microphone', 'chat', 'desktop', 'fullscreen', 'hangup']
            }}
            interfaceConfigOverwrite={{
              DISABLE_JOIN_LEAVE_NOTIFICATIONS: true,
              ENABLE_DISPLAY_NAME_CHANGE: false,
              HIDE_INVITE_MORE_HEADER: true,
              DISABLE_FOCUS_INDICATOR: true,
              SHOW_JITSI_WATERMARK: false,
              DEFAULT_BACKGROUND: '#09090b'
            }}
            userInfo={{ displayName }}
            getIFrameRef={(iframe) => {
              iframe.style.height = '100%';
              iframe.style.width = '100%';
              iframe.style.border = '0';
            }}
          />
        </div>
        <aside className="chat-sidebar classroom-help">
          <h3>{classTitle}</h3>
          <div className="chat-messages">
            <p><strong>Turn on your camera</strong></p>
            <p>Use the camera button in the meeting toolbar. If the browser asks, choose Allow for camera and microphone access.</p>
            <p>The chat button in the meeting toolbar opens the live room chat.</p>
          </div>
        </aside>
      </main>
    </div>
  );
}