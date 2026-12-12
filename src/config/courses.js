const COURSES = [
  { id: 'btech-cse', name: 'B.Tech Computer Science & Engineering', duration: '4 Years', totalFee: 120000 },
  { id: 'btech-aiml', name: 'B.Tech AI & Machine Learning', duration: '4 Years', totalFee: 135000 },
  { id: 'bca', name: 'Bachelor of Computer Applications (BCA)', duration: '3 Years', totalFee: 75000 },
  { id: 'bsc-it', name: 'B.Sc Information Technology', duration: '3 Years', totalFee: 65000 },
  { id: 'mca', name: 'Master of Computer Applications (MCA)', duration: '2 Years', totalFee: 95000 },
  { id: 'mba', name: 'Master of Business Administration (MBA)', duration: '2 Years', totalFee: 110000 },
];

function getCourseByName(name) {
  return COURSES.find((c) => c.name === name) || null;
}

module.exports = { COURSES, getCourseByName };
