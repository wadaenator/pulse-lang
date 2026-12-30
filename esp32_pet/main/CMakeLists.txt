idf_component_register(SRCS main.c brain_rt.c INCLUDE_DIRS . ../.. LDFRAGMENTS linker.lf PRIV_REQUIRES esp_driver_spi esp_driver_gpio esp_driver_ledc esp_adc esp_timer)
if(NOT CMAKE_BUILD_EARLY_EXPANSION)
  target_compile_options(${COMPONENT_LIB} PRIVATE -Wno-error -Wno-misleading-indentation -Wno-unused-function -Wno-unused-variable -fwrapv)
endif()
