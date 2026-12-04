const { getModel } = require("../config/adapter");
const getLecturerModel = () => getModel("Lecturer");

// @desc    Create a new lecturer
// @route   POST /api/lecturers
// @access  Private/Admin
const createLecturer = async (req, res) => {
  try {
    let lecturerData = req.body;
    
    // Support multipart form if needed
    if (typeof req.body.lecturerData === "string") {
      lecturerData = JSON.parse(req.body.lecturerData);
    }

    const baseUrl = `${req.protocol}://${req.get("host")}`;
    let finalPhotoUrl = lecturerData.photoUrl || "";

    if (req.file) {
      finalPhotoUrl = `${baseUrl}/uploads/${req.file.filename}`;
    }

    const lecturer = await getLecturerModel().create({
      ...lecturerData,
      photoUrl: finalPhotoUrl,
    });

    res.status(201).json({
      success: true,
      lecturer,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Get all lecturers
// @route   GET /api/lecturers
// @access  Public
const getAllLecturers = async (req, res) => {
  try {
    const lecturers = await getLecturerModel().find({});
    res.json({
      success: true,
      count: lecturers.length,
      lecturers,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Get lecturer by ID
// @route   GET /api/lecturers/:id
// @access  Public
const getLecturerById = async (req, res) => {
  try {
    const lecturer = await getLecturerModel().findById(req.params.id);

    if (!lecturer) {
      return res.status(404).json({
        success: false,
        message: "Lecturer not found",
      });
    }

    res.json({
      success: true,
      lecturer,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Update a lecturer
// @route   PUT /api/lecturers/:id
// @access  Private/Admin
const updateLecturer = async (req, res) => {
  try {
    let lecturerData = req.body;
    
    // Support multipart form if needed
    if (typeof req.body.lecturerData === "string") {
      lecturerData = JSON.parse(req.body.lecturerData);
    }

    const baseUrl = `${req.protocol}://${req.get("host")}`;
    
    if (req.file) {
      lecturerData.photoUrl = `${baseUrl}/uploads/${req.file.filename}`;
    }

    const lecturer = await getLecturerModel().findByIdAndUpdate(req.params.id, lecturerData, {
      new: true,
      runValidators: true,
    });

    if (!lecturer) {
      return res.status(404).json({
        success: false,
        message: "Lecturer not found",
      });
    }

    res.json({
      success: true,
      lecturer,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Delete a lecturer
// @route   DELETE /api/lecturers/:id
// @access  Private/Admin
const deleteLecturer = async (req, res) => {
  try {
    const lecturer = await getLecturerModel().findByIdAndDelete(req.params.id);

    if (!lecturer) {
      return res.status(404).json({
        success: false,
        message: "Lecturer not found",
      });
    }

    res.json({
      success: true,
      message: "Lecturer deleted",
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

module.exports = {
  createLecturer,
  getAllLecturers,
  getLecturerById,
  updateLecturer,
  deleteLecturer,
};
