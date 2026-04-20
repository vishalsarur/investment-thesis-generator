const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;
const LinkedInStrategy = require('passport-linkedin-oauth2').Strategy;
const pool = require('./database');

passport.use(new GoogleStrategy({
  clientID: process.env.GOOGLE_CLIENT_ID,
  clientSecret: process.env.GOOGLE_CLIENT_SECRET,
  callbackURL: process.env.GOOGLE_CALLBACK_URL,
}, async (accessToken, refreshToken, profile, done) => {
  try {
    const email = profile.emails[0].value;
    const name = profile.displayName;

    // Upsert user
    const result = await pool.query(
      `INSERT INTO users (email, name, oauth_provider, oauth_id)
       VALUES ($1, $2, 'google', $3)
       ON CONFLICT (email) DO UPDATE SET oauth_provider = 'google', oauth_id = $3, name = $2
       RETURNING *`,
      [email, name, profile.id]
    );
    return done(null, result.rows[0]);
  } catch (err) {
    return done(err);
  }
}));

passport.use(new LinkedInStrategy({
  clientID: process.env.LINKEDIN_CLIENT_ID,
  clientSecret: process.env.LINKEDIN_CLIENT_SECRET,
  callbackURL: process.env.LINKEDIN_CALLBACK_URL,
  scope: ['r_emailaddress', 'r_liteprofile'],
}, async (accessToken, refreshToken, profile, done) => {
  try {
    const email = profile.emails[0].value;
    const name = profile.displayName;

    const result = await pool.query(
      `INSERT INTO users (email, name, oauth_provider, oauth_id)
       VALUES ($1, $2, 'linkedin', $3)
       ON CONFLICT (email) DO UPDATE SET oauth_provider = 'linkedin', oauth_id = $3, name = $2
       RETURNING *`,
      [email, name, profile.id]
    );
    return done(null, result.rows[0]);
  } catch (err) {
    return done(err);
  }
}));

passport.serializeUser((user, done) => done(null, user.id));
passport.deserializeUser(async (id, done) => {
  try {
    const result = await pool.query('SELECT * FROM users WHERE id = $1', [id]);
    done(null, result.rows[0]);
  } catch (err) {
    done(err);
  }
});
