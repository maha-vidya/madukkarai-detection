export const getDashboardStats = async (req, res) => {

    try {

        return res.status(200).json({
            success: true,
            backend: "Online",
            database: "Connected",
            model: "Not Trained",
            todayDetections: 0,
            totalDetections: 0
        });

    } catch (error) {

        return res.status(500).json({
            success: false,
            message: error.message
        });

    }

};