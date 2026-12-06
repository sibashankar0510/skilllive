import Navbar from '../components/Navbar';
import './Leaderboard.css';

const topLearners = [
  { rank: 1, name: 'Alex Student', points: 450, streak: 12, avatar: 'https://i.pravatar.cc/150?img=11' },
  { rank: 2, name: 'Priya Sharma', points: 380, streak: 8, avatar: 'https://i.pravatar.cc/150?img=5' },
  { rank: 3, name: 'Rahul Verma', points: 340, streak: 4, avatar: 'https://i.pravatar.cc/150?img=3' },
  { rank: 4, name: 'Sneha Patel', points: 310, streak: 5, avatar: 'https://i.pravatar.cc/150?img=9' },
  { rank: 5, name: 'Arjun Singh', points: 290, streak: 3, avatar: 'https://i.pravatar.cc/150?img=8' },
];

const topInstructors = [
  { rank: 1, name: 'Prof. Sarah Jenkins', rating: 4.9, classes: 12, avatar: 'https://i.pravatar.cc/150?img=20' },
  { rank: 2, name: 'Mike Ross', rating: 4.8, classes: 8, avatar: 'https://i.pravatar.cc/150?img=12' },
  { rank: 3, name: 'Dr. Anjali Desai', rating: 4.7, classes: 15, avatar: 'https://i.pravatar.cc/150?img=25' },
  { rank: 4, name: 'Vikram Malhotra', rating: 4.6, classes: 6, avatar: 'https://i.pravatar.cc/150?img=13' },
];

export default function Leaderboard() {
  return (
    <div className="leaderboard-container">
      <div className="glow glow-1"></div>
      <div className="glow glow-2"></div>
      <Navbar />

      <main className="leaderboard-main">
        <div className="leaderboard-header">
          <h1>Hall of Fame</h1>
          <p>Top learners and instructors on SkillLive.</p>
        </div>

        <div className="section-title">
          <h2>Top Learners</h2>
          <div className="time-filter">
            <button className="active">This Week</button>
            <button>All Time</button>
          </div>
        </div>

        <div className="podium-container">
          {/* 2nd Place */}
          <div className="podium-item rank-2">
            <img src={topLearners[1].avatar} alt="2nd" className="podium-avatar" />
            <div className="podium-name">{topLearners[1].name}</div>
            <div className="podium-points">{topLearners[1].points} pts</div>
            <div className="podium-block">
              <span className="podium-rank">#2</span>
            </div>
          </div>

          {/* 1st Place */}
          <div className="podium-item rank-1">
            <div className="crown">👑</div>
            <img src={topLearners[0].avatar} alt="1st" className="podium-avatar" />
            <div className="podium-name">{topLearners[0].name}</div>
            <div className="podium-points">{topLearners[0].points} pts</div>
            <div className="podium-block">
              <span className="podium-rank">#1</span>
            </div>
          </div>

          {/* 3rd Place */}
          <div className="podium-item rank-3">
            <img src={topLearners[2].avatar} alt="3rd" className="podium-avatar" />
            <div className="podium-name">{topLearners[2].name}</div>
            <div className="podium-points">{topLearners[2].points} pts</div>
            <div className="podium-block">
              <span className="podium-rank">#3</span>
            </div>
          </div>
        </div>

        <div className="ranked-table">
          {topLearners.slice(3).map((user) => (
            <div key={user.rank} className="table-row">
              <div className="col-rank">#{user.rank}</div>
              <div className="col-avatar">
                <img src={user.avatar} alt={user.name} />
              </div>
              <div className="col-name">{user.name}</div>
              <div className="col-trend">▲ 2</div>
              {/* Replaced Emoji with sleek text badge */}
              <div className="col-streak">
                <span className="streak-badge">{user.streak} Day Streak</span>
              </div>
              <div className="col-points">{user.points} pts</div>
            </div>
          ))}
        </div>

        <hr className="section-divider" />

        <div className="section-title">
          <h2>Top Instructors</h2>
        </div>

        <div className="ranked-table instructor-table">
          {topInstructors.map((teacher) => (
            <div key={teacher.rank} className="table-row">
              <div className="col-rank">#{teacher.rank}</div>
              <div className="col-avatar">
                <img src={teacher.avatar} alt={teacher.name} />
              </div>
              <div className="col-name">{teacher.name}</div>
              <div className="col-classes">{teacher.classes} Classes Taught</div>
              <div className="col-rating">{teacher.rating} ★</div>
            </div>
          ))}
        </div>

      </main>
    </div>
  );
}