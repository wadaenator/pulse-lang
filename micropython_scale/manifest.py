include("$(PORT_DIR)/boards/manifest.py")
freeze(".", ("main.py", "brain.py", "pulse_rt.py", "trace.py"))
