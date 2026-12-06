import { useState } from 'react';
import { Link } from 'react-router-dom';
import Navbar from '../components/Navbar';
import './Feedback.css';

export default function Feedback() {
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (rating === 0) return alert("Please select a star rating!");
    setSubmitted(true);
  };

  return (
    <div className="feedback-container">
      <div className="glow glow-1"></div>
      <Navbar />

      <main className="feedback-main">
        <div className="feedback-card">
          
          {!submitted ? (
            <>
              <h1>How was the class?</h1>
              <p>Your feedback helps instructors improve and earns you Star Points!</p>

              {/* Star Rating */}
              <div className="star-rating">
                {[...Array(5)].map((star, index) => {
                  const ratingValue = index + 1;
                  return (
                    <label key={index}>
                      <input 
                        type="radio" 
                        name="rating" 
                        value={ratingValue} 
                        onClick={() => setRating(ratingValue)}
                      />
                      <span 
                        className={`star ${ratingValue <= (hover || rating) ? "active" : ""}`}
                        onMouseEnter={() => setHover(ratingValue)}
                        onMouseLeave={() => setHover(0)}
                      >
                        ★
                      </span>
                    </label>
                  );
                })}
              </div>

              <form onSubmit={handleSubmit} className="feedback-form">
                <textarea 
                  placeholder="Leave a comment (optional)..." 
                  rows="4"
                ></textarea>
                <button type="submit" className="btn-primary submit-feedback-btn">
                  Submit Feedback & Earn 10 ⭐
                </button>
              </form>
            </>
          ) : (
            <div className="success-screen">
              <h1>Thank You! 🎉</h1>
              <p>You have successfully earned <strong>10 Star Points</strong> for your feedback.</p>
              <Link to="/" className="btn-primary">Back to Home</Link>
            </div>
          )}

        </div>
      </main>
    </div>
  );
}