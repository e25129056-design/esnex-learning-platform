const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const { getModel } = require('./config/adapter');

async function checkAssessments() {
  try {
    const Assessment = getModel('Assessment');
    const assessments = await Assessment.find({});
    console.log('TOTAL_ASSESSMENTS:', assessments.length);
    assessments.forEach(a => {
      console.log(`- ID: ${a._id}, Name: ${a.name}, Subject: ${a.subject}, Status: ${a.status}, Visibility: ${a.visibility}, Type: ${a.type}`);
    });
    process.exit(0);
  } catch (err) {
    console.error('ERROR:', err);
    process.exit(1);
  }
}

checkAssessments();
