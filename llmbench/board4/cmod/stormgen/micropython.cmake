add_library(usermod_stormgen INTERFACE)
target_sources(usermod_stormgen INTERFACE ${CMAKE_CURRENT_LIST_DIR}/stormgen.c)
target_include_directories(usermod_stormgen INTERFACE ${CMAKE_CURRENT_LIST_DIR})
target_link_libraries(usermod INTERFACE usermod_stormgen)
